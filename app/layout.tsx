import './globals.css';

export const metadata = {
  title: 'GitHub 编程语言使用量百分比查询',
  description: '查询自己哪个语言用的最多吧！',
};

export default function RootLayout({
                                     children,
                                   }: {
  children: React.ReactNode;
}) {
  return (
      <html lang="zh">
      <body className="bg-slate-50/50 min-h-screen">{children}</body>
      </html>
  );
}