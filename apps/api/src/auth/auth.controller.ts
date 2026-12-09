import { Controller, Get, Patch, Post, Req, Res, Query, Body, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { Response, Request } from 'express';
import { prisma } from '@arcnotesai/db';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /**
   * POST /auth/google/start
   * Redirects user to Google OAuth consent screen.
   */
  @Get('google/start')
  googleStart(@Res() res: Response) {
    const url = this.authService.getGoogleAuthUrl();
    return res.redirect(url);
  }

  /**
   * GET /auth/google/callback
   * Google redirects here after user consents.
   */
  @Get('google/callback')
  async googleCallback(
    @Query('code') code: string,
    @Res() res: Response,
  ) {
    try {
      const { token, user } = await this.authService.handleGoogleCallback(code);

      // Set JWT as httpOnly cookie
      res.cookie('arcnotes_token', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
      });

      // Redirect to dashboard
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
      return res.redirect(`${appUrl}/dashboard`);
    } catch (error) {
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
      return res.redirect(`${appUrl}/login?error=auth_failed`);
    }
  }

  /**
   * GET /auth/me
   * Returns current authenticated user, or 401 if no/invalid token.
   */
  @Get('me')
  async me(@Req() req: Request) {
    const token = req.cookies?.arcnotes_token;
    if (!token) {
      throw new UnauthorizedException('Not authenticated');
    }
    const user = await this.authService.validateToken(token);
    if (!user) {
      throw new UnauthorizedException('Invalid or expired token');
    }
    return { user };
  }

  /**
   * GET /auth/me/settings
   * Returns the current user's settings JSON.
   */
  @Get('me/settings')
  async getSettings(@Req() req: Request) {
    const token = req.cookies?.arcnotes_token;
    if (!token) throw new UnauthorizedException('Not authenticated');
    const user = await this.authService.validateToken(token);
    if (!user) throw new UnauthorizedException('Invalid or expired token');
    return { settings: user.settings || {} };
  }

  /** PATCH /auth/me/settings - merge a partial settings object into the user record. */
  @Patch('me/settings')
  async updateSettings(@Req() req: Request, @Body() body: Record<string, unknown>) {
    const token = req.cookies?.arcnotes_token;
    if (!token) throw new UnauthorizedException('Not authenticated');
    const user = await this.authService.validateToken(token);
    if (!user) throw new UnauthorizedException('Invalid or expired token');
    const settings = await this.authService.updateUserSettings(user.id, body);
    return { settings };
  }

  /**
   * GET /auth/logout
   * Clears auth cookie.
   */
  @Get('logout')
  logout(@Res() res: Response) {
    res.clearCookie('arcnotes_token');
    return res.json({ success: true });
  }

  /**
   * POST /auth/google/disconnect
   * Removes the user's Google OAuth integration so they can re-auth fresh.
   * The session cookie is preserved so the user stays signed in.
   */
  @Post('google/disconnect')
  async disconnectGoogle(@Req() req: Request) {
    const token = req.cookies?.arcnotes_token;
    if (!token) throw new UnauthorizedException('Not authenticated');
    const user = await this.authService.validateToken(token);
    if (!user) throw new UnauthorizedException('Invalid or expired token');

    await prisma.integration.deleteMany({
      where: { userId: user.id, type: 'google_oauth' },
    });
    return { disconnected: true };
  }
}
