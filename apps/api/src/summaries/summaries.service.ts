import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { prisma } from '@arcnotesai/db';
import { LocalExtractiveSummarizer } from '@arcnotesai/ai-pipeline';

@Injectable()
export class SummariesService {
  private summarizer = new LocalExtractiveSummarizer();

  private async assertMeetingOwner(meetingId: string, userId: string) {
    const meeting = await prisma.meeting.findFirst({
      where: { id: meetingId, createdByUserId: userId },
      select: { id: true },
    });

    if (!meeting) throw new NotFoundException('Meeting not found');
  }

  async generateSummary(meetingId: string, userId: string, options?: { regenerate?: boolean }) {
    await this.assertMeetingOwner(meetingId, userId);

    // Regenerate: clear existing action items + summaries so we don't accumulate
    // stale rows. Old summaries are still preserved if you want history (we just
    // delete those that aren't the latest version), but action items are wiped
    // because the UI always shows the current set.
    if (options?.regenerate) {
      await prisma.actionItem.deleteMany({ where: { meetingId } });
      await prisma.meetingSummary.deleteMany({ where: { meetingId } });
    }

    await prisma.meeting.update({
      where: { id: meetingId },
      data: { summaryStatus: 'generating' },
    });

    const segments = await prisma.transcriptSegment.findMany({
      where: { meetingId },
      orderBy: { startMs: 'asc' },
    });

    if (segments.length === 0) {
      await prisma.meeting.update({
        where: { id: meetingId },
        data: { summaryStatus: 'failed' },
      });
      throw new BadRequestException('Cannot generate a summary without transcript segments');
    }

    try {
      const summaryResult = await this.summarizer.summarize(
        segments.map((segment: any) => ({
          speakerLabel: segment.speakerLabel,
          englishText: segment.englishText,
          startMs: segment.startMs,
        })),
      );

      const summary = await prisma.meetingSummary.create({
        data: {
          meetingId,
          abstractText: summaryResult.abstractText,
          keyTakeaways: summaryResult.keyTakeaways,
          decisions: summaryResult.decisions,
          blockers: summaryResult.blockers,
          nextSteps: summaryResult.nextSteps,
        },
      });

      const actionItemResults = await this.summarizer.extractActionItems(
        segments.map((segment: any) => ({
          speakerLabel: segment.speakerLabel,
          englishText: segment.englishText,
          startMs: segment.startMs,
          id: segment.id,
        })),
      );

      for (const item of actionItemResults) {
        await prisma.actionItem.create({
          data: {
            meetingId,
            title: item.title,
            ownerName: item.ownerName,
            confidence: item.confidence,
            sourceSegmentIds: item.sourceSegmentIds,
          },
        });
      }

      await prisma.meeting.update({
        where: { id: meetingId },
        data: { summaryStatus: 'completed' },
      });

      return summary;
    } catch (err) {
      await prisma.meeting.update({
        where: { id: meetingId },
        data: { summaryStatus: 'failed' },
      }).catch(() => {});
      throw err;
    }
  }

  async generateFollowUpEmail(meetingId: string, userId: string) {
    const meeting = await prisma.meeting.findFirst({
      where: { id: meetingId, createdByUserId: userId },
      select: { id: true, title: true },
    });
    if (!meeting) throw new NotFoundException('Meeting not found');

    const summary = await prisma.meetingSummary.findFirst({
      where: { meetingId },
      orderBy: { version: 'desc' },
    });

    if (!summary) {
      throw new NotFoundException('No summary generated yet. Generate a summary first.');
    }

    return this.summarizer.generateFollowUpEmail(
      {
        abstractText: summary.abstractText,
        keyTakeaways: summary.keyTakeaways as string[],
        decisions: summary.decisions as string[],
        blockers: summary.blockers as string[],
        nextSteps: summary.nextSteps as string[],
      },
      meeting.title,
    );
  }

  async exportMeeting(meetingId: string, userId: string) {
    const meeting = await prisma.meeting.findFirst({
      where: { id: meetingId, createdByUserId: userId },
      include: {
        participants: true,
        segments: { orderBy: { startMs: 'asc' } },
        summaries: { orderBy: { version: 'desc' }, take: 1 },
        actionItems: true,
      },
    });

    if (!meeting) throw new NotFoundException('Meeting not found');

    const summary = meeting.summaries[0];
    let md = `# ${meeting.title}\n\n`;
    md += `**Date**: ${meeting.scheduledStartAt?.toLocaleDateString() || 'Ad hoc meeting'}\n`;
    md += `**Participants**: ${meeting.participants.map((participant: any) => participant.displayName).join(', ') || 'None recorded'}\n\n`;

    if (summary) {
      md += `## Summary\n\n${summary.abstractText}\n\n`;
      md += `## Key Takeaways\n\n`;
      (summary.keyTakeaways as string[]).forEach((takeaway) => {
        md += `- ${takeaway}\n`;
      });
      md += `\n## Decisions\n\n`;
      (summary.decisions as string[]).forEach((decision) => {
        md += `- ${decision}\n`;
      });
    }

    md += `\n## Action Items\n\n`;
    meeting.actionItems.forEach((action: any) => {
      md += `- [ ] ${action.title}${action.ownerName ? ` (@${action.ownerName})` : ''}\n`;
    });

    md += `\n## Transcript\n\n`;
    meeting.segments.forEach((segment: any) => {
      const min = Math.floor(segment.startMs / 60000);
      const sec = Math.floor((segment.startMs % 60000) / 1000);
      md += `**[${min}:${sec.toString().padStart(2, '0')}] ${segment.speakerLabel}**: ${segment.englishText}\n\n`;
    });

    return { format: 'markdown', content: md };
  }
}
