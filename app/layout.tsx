import type { Metadata, Viewport } from "next"
import "@fontsource-variable/inter/wght.css"
import "@fontsource-variable/inter-tight/wght.css"
import "@fontsource-variable/dm-sans"
import "@fontsource-variable/onest/wght.css"
import { Providers } from "@/components/providers"
import { ErrorReporter } from "@/components/error-reporter"
import { demoEnabled } from "@/lib/demo-mode"
import "./globals.css"

export const metadata: Metadata = {
  title: { default: "EVOFIT — plataforma para personal trainers", template: "%s · EVOFIT" },
  description: "Para personal trainers autônomos: monte fichas, acompanhe a execução série a série pelo celular do aluno e veja quem precisa de atenção.",
  appleWebApp: { capable: true, statusBarStyle: "black-translucent", title: "EVOFIT" },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f3f1" },
    { media: "(prefers-color-scheme: dark)", color: "#101012" },
  ],
}

/** Aplica o tema salvo antes da pintura, evitando flash de tema incorreto. */
const themeScript = `try{var t=localStorage.getItem("evofit:theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`

/** Abertura: só na primeira carga da aba numa área do app (ver components/splash.tsx). */
const splashScript = `try{if(/^\\/(aluno|studio|admin)(\\/|$)/.test(location.pathname)&&!sessionStorage.getItem("evofit:abertura")){sessionStorage.setItem("evofit:abertura","1");document.documentElement.dataset.splash="on"}}catch(e){}`

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript + splashScript }} />
      </head>
      <body>
        <Providers demo={demoEnabled()}>
          <ErrorReporter />
          {children}
        </Providers>
      </body>
    </html>
  )
}
