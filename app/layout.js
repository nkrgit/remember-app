import './globals.css';

export const metadata = { title: 'Remember', description: 'Talk for a minute a day. Remember brings the good moments back.' };
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#ffffff' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600&family=Inter:wght@400;500;600&display=swap" rel="stylesheet" />
      </head>
      <body><div className="app">{children}</div></body>
    </html>
  );
}
