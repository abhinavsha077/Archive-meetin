import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { prisma } from '@arcnotesai/db';

@Injectable()
export class AuthService {
  constructor(private readonly jwtService: JwtService) {}

  /**
   * Build the Google OAuth consent URL.
   */
  getGoogleAuthUrl(): string {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const redirectUri = process.env.GOOGLE_REDIRECT_URI || 'http://localhost:4000/auth/google/callback';

    const params = new URLSearchParams({
      client_id: clientId || '',
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: [
        'openid',
        'email',
        'profile',
        'https://www.googleapis.com/auth/calendar.readonly',
      ].join(' '),
      access_type: 'offline',
      prompt: 'consent',
    });

    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  /**
   * Exchange Google auth code for tokens, upsert user, return JWT.
   */
  async handleGoogleCallback(code: string) {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const redirectUri = process.env.GOOGLE_REDIRECT_URI || 'http://localhost:4000/auth/google/callback';

    // Exchange code for tokens
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });

    const tokenData = await tokenRes.json();

    if (!tokenData.access_token) {
      throw new UnauthorizedException('Failed to exchange Google auth code');
    }

    // Fetch user profile
    const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profile = await profileRes.json();

    // Upsert user in database
    const user = await prisma.user.upsert({
      where: { email: profile.email },
      update: {
        name: profile.name,
        avatarUrl: profile.picture,
      },
      create: {
        email: profile.email,
        name: profile.name,
        avatarUrl: profile.picture,
      },
    });

    // Local MVP stores raw OAuth tokens in the current schema. Encrypt these
    // fields before production deployment.
    await prisma.integration.upsert({
      where: {
        userId_type: { userId: user.id, type: 'google_oauth' },
      },
      update: {
        accessTokenEncrypted: tokenData.access_token,
        refreshTokenEncrypted: tokenData.refresh_token || undefined,
        expiresAt: tokenData.expires_in
          ? new Date(Date.now() + tokenData.expires_in * 1000)
          : undefined,
      },
      create: {
        userId: user.id,
        type: 'google_oauth',
        accessTokenEncrypted: tokenData.access_token,
        refreshTokenEncrypted: tokenData.refresh_token || undefined,
        expiresAt: tokenData.expires_in
          ? new Date(Date.now() + tokenData.expires_in * 1000)
          : undefined,
      },
    });

    // Create default workspace if none exists
    const existingWorkspace = await prisma.workspace.findFirst({
      where: { ownerUserId: user.id },
    });
    if (!existingWorkspace) {
      await prisma.workspace.create({
        data: {
          name: `${profile.given_name || user.name}'s Workspace`,
          ownerUserId: user.id,
        },
      });
    }

    // Sign JWT
    const token = this.jwtService.sign({
      sub: user.id,
      email: user.email,
    });

    return { token, user };
  }

  /**
   * Validate a JWT and return the user.
   */
  async validateToken(token: string) {
    try {
      const payload = this.jwtService.verify(token);
      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
      });
      return user;
    } catch {
      return null;
    }
  }

  /** Merge new keys into the user's settings JSON. */
  async updateUserSettings(userId: string, patch: Record<string, unknown>) {
    const current = await prisma.user.findUnique({
      where: { id: userId },
      select: { settings: true },
    });
    const merged = { ...(current?.settings as object || {}), ...patch };
    const updated = await prisma.user.update({
      where: { id: userId },
      data: { settings: merged as any },
      select: { settings: true },
    });
    return updated.settings;
  }
}
