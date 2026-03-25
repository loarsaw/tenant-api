export interface UserInvitedData {
  inviteeName:   string;   
  inviteeEmail:  string;
  tenantName:    string;
  inviterName:   string;   
  role:          string;   
}

export interface EmailTemplate {
  subject: string;
  html:    string;
  text:    string;
}

export function userInvitedTemplate(data: UserInvitedData): EmailTemplate {
  const subject = `You've been invited to join ${data.tenantName}`;

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${subject}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; margin: 0; padding: 0; background: #f5f5f5; color: #1a1a1a; }
    .wrapper { max-width: 560px; margin: 40px auto; background: #ffffff; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.1); }
    .header { background: #0f172a; padding: 32px; text-align: center; }
    .header h1 { color: #ffffff; margin: 0; font-size: 22px; font-weight: 600; }
    .body { padding: 32px; }
    .body p { margin: 0 0 16px; line-height: 1.6; }
    .badge { display: inline-block; background: #f0f9ff; color: #0369a1; border: 1px solid #bae6fd; border-radius: 4px; padding: 2px 10px; font-size: 13px; font-weight: 500; }
    .detail-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 16px; margin: 20px 0; }
    .detail-box p { margin: 4px 0; font-size: 14px; color: #475569; }
    .detail-box strong { color: #0f172a; }
    .footer { padding: 20px 32px; border-top: 1px solid #e2e8f0; text-align: center; }
    .footer p { margin: 0; font-size: 12px; color: #94a3b8; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <h1>You have been invited</h1>
    </div>
    <div class="body">
      <p>Hi <strong>${escHtml(data.inviteeName)}</strong>,</p>
      <p>
        <strong>${escHtml(data.inviterName)}</strong> has invited you to join
        <strong>${escHtml(data.tenantName)}</strong> as a
        <span class="badge">${escHtml(data.role)}</span>.
      </p>
      <div class="detail-box">
        <p><strong>Organisation:</strong> ${escHtml(data.tenantName)}</p>
        <p><strong>Your email:</strong> ${escHtml(data.inviteeEmail)}</p>
        <p><strong>Your role:</strong> ${escHtml(data.role)}</p>
        <p><strong>Invited by:</strong> ${escHtml(data.inviterName)}</p>
      </div>
      <p>
        Use your API key to authenticate with the platform. If you have not
        received your API key, contact <strong>${escHtml(data.inviterName)}</strong>.
      </p>
      <p style="color:#64748b; font-size:14px;">
        If you did not expect this invitation, you can safely ignore this email.
      </p>
    </div>
    <div class="footer">
      <p>This is an automated message — please do not reply directly to this email.</p>
    </div>
  </div>
</body>
</html>`;

  const text = `
Hi ${data.inviteeName},

${data.inviterName} has invited you to join ${data.tenantName} as a ${data.role}.

Organisation : ${data.tenantName}
Your email   : ${data.inviteeEmail}
Your role    : ${data.role}
Invited by   : ${data.inviterName}

Use your API key to authenticate with the platform.

If you did not expect this invitation, you can safely ignore this email.
`.trim();

  return { subject, html, text };
}

function escHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}