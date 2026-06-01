import { NextRequest, NextResponse } from 'next/server';

export async function GET(request: NextRequest) {
    const { searchParams } = new URL(request.url);
    const username = searchParams.get('username') || 'your-username';

    // 返回一个自包含的 HTML 组件
    const htmlContent = `
    <div id="github-stats-widget" style="padding: 20px; border: 1px solid #e5e7eb; border-radius: 16px; font-family: sans-serif; background: white; max-width: 400px;">
        <h3 style="margin-top:0;">@${username} 的技术栈</h3>
        <iframe src="${process.env.NEXT_PUBLIC_APP_URL}/?username=${username}" 
                width="100%" height="400" frameborder="0" scrolling="no">
        </iframe>
        <p style="font-size: 12px; color: #6b7280; text-align: center;">由 GitHub Analyzer 生成</p>
    </div>
    `;

    return new NextResponse(htmlContent, {
        headers: { 'Content-Type': 'text/html' }
    });
}