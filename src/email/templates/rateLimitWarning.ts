import { EmailTemplate } from './userInvited';

export interface RateLimitWarningData {
  ownerName:    string;
  tenantName:   string;
  currentCount: number;
  limit:        number;
  percentage:   number;   
  resetAt:      string;   
}

export function rateLimitWarningTemplate(data: RateLimitWarningData): EmailTemplate {
  const subject = `[Warning] ${data.tenantName} is at ${data.percentage}% of its API rate limit`;

  const resetDate = new Date(data.resetAt).toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone:  'UTC',
  });

  const remaining = data.limit - data.currentCount;
  const barFilled = Math.min(100, data.percentage);
  // const barEmpty  = 100 - barFilled;
// 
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
    .header { background: #713f12; padding: 32px; text-align: center; }
    .header h1 { color: #ffffff; margin: 0; font-size: 22px; font-weight: 600; }
    .header p  { color: #fef08a; margin: 8px 0 0; font-size: 14px; }
    .body { padding: 32px; }
    .body p { margin: 0 0 16px; line-height: 1.6; }
    .meter-label { display: flex; justify-content: space-between; font-size: 13px; color: #64748b; margin-bottom: 6px; }
    .meter { height: 16px; background: #e2e8f0; border-radius: 8px; overflow: hidden; margin-bottom: 20px; }
    .meter-fill { height: 100%; background: linear-gradient(90deg, #f59e0b, #ef4444); border-radius: 8px; width: ${barFilled}%; }
    .stat-row { display: flex; gap: 12px; margin: 20px 0; }
    .stat { flex: 1; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 14px; text-align: center; }
    .stat .num { font-size: 24px; font-weight: 700; color: #0f172a; }
    .stat .lbl { font-size: 11px; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.05em; margin-top: 4px; }
    .info-box { background: #fffbeb; border: 1px solid #fde68a; border-radius: 6px; padding: 16px; margin: 20px 0; }
    .info-box p { margin: 4px 0; font-size: 14px; color: #78350f; }
    .footer { padding: 20px 32px; border-top: 1px solid #e2e8f0; text-align: center; }
    .footer p { margin: 0; font-size: 12px; color: #94a3b8; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <h1>Rate Limit Warning</h1>
      <p>${escHtml(data.tenantName)} — ${data.percentage}% of limit used</p>
    </div>
    <div class="body">
      <p>Hi <strong>${escHtml(data.ownerName)}</strong>,</p>
      <p>
        Your organisation <strong>${escHtml(data.tenantName)}</strong> is approaching
        its API rate limit for the current window. You have used
        <strong>${data.percentage}%</strong> of your allowed requests.
      </p>

      <div class="meter-label">
        <span>0</span>
        <span>${data.currentCount.toLocaleString()} / ${data.limit.toLocaleString()} requests</span>
        <span>${data.limit.toLocaleString()}</span>
      </div>
      <div class="meter">
        <div class="meter-fill"></div>
      </div>

      <div class="stat-row">
        <div class="stat">
          <div class="num">${data.currentCount.toLocaleString()}</div>
          <div class="lbl">Used</div>
        </div>
        <div class="stat">
          <div class="num">${remaining.toLocaleString()}</div>
          <div class="lbl">Remaining</div>
        </div>
        <div class="stat">
          <div class="num">${data.limit.toLocaleString()}</div>
          <div class="lbl">Limit / min</div>
        </div>
      </div>

      <div class="info-box">
        <p><strong>Window resets at:</strong> ${escHtml(resetDate)} UTC</p>
        <p style="margin-top:8px;">
          Once the limit is reached, all requests will return HTTP 429
          until the window resets.
        </p>
      </div>

      <p>
        If this usage is unexpected, review your integration for runaway loops
        or consider caching responses to reduce request volume.
      </p>

      <p style="color:#64748b; font-size:13px;">
        This warning is sent at most once per hour. You will receive another
        notification if the limit is breached.
      </p>
    </div>
    <div class="footer">
      <p>This is an automated notification — please do not reply to this email.</p>
    </div>
  </div>
</body>
</html>`;

  const text = `
[Warning] ${data.tenantName} is at ${data.percentage}% of its API rate limit

Hi ${data.ownerName},

Your organisation ${data.tenantName} is approaching its API rate limit.

Used      : ${data.currentCount.toLocaleString()} requests
Remaining : ${remaining.toLocaleString()} requests
Limit     : ${data.limit.toLocaleString()} requests per minute
Resets at : ${resetDate} UTC

Once the limit is reached, all requests will return HTTP 429
until the window resets.

This warning is sent at most once per hour.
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