import './globals.css';

export const metadata = { title: 'Lantern', description: 'Talk for a minute a day. Lantern brings the good moments back.' };
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#FFE3A3' };

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Lora:wght@600;700&family=Nunito+Sans:wght@400;600;700&display=swap" rel="stylesheet" />
      </head>
      <body><div className="app">{children}</div></body>
    </html>
  );
}
