"use client"

import { useEffect, useRef, useState } from "react"
import Script from "next/script"
import { initGoogleSignIn, renderGoogleSignInButton } from "@/lib/google-sign-in"

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: Record<string, unknown>) => void
          renderButton: (element: HTMLElement, config: Record<string, unknown>) => void
        }
      }
    }
  }
}

type GoogleSignInButtonProps = {
  containerId: string
  onCredential: (credential: string) => void | Promise<void>
  className?: string
}

export function GoogleSignInButton({ containerId, onCredential, className }: GoogleSignInButtonProps) {
  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID
  const [scriptReady, setScriptReady] = useState(false)
  const onCredentialRef = useRef(onCredential)
  const renderedRef = useRef(false)

  useEffect(() => {
    onCredentialRef.current = onCredential
  }, [onCredential])

  useEffect(() => {
    if (!googleClientId || !scriptReady) {
      return
    }

    const initialized = initGoogleSignIn({
      clientId: googleClientId,
      onCredential: (credential) => onCredentialRef.current(credential),
    })

    if (!initialized || renderedRef.current) {
      return
    }

    const target = document.getElementById(containerId)
    if (!target) {
      return
    }

    const rafId = window.requestAnimationFrame(() => {
      const ok = renderGoogleSignInButton(target)
      if (ok) {
        renderedRef.current = true
      }
    })

    return () => {
      window.cancelAnimationFrame(rafId)
      renderedRef.current = false
    }
  }, [googleClientId, scriptReady, containerId])

  if (!googleClientId) {
    return null
  }

  return (
    <>
      <Script
        src="https://accounts.google.com/gsi/client"
        strategy="afterInteractive"
        onLoad={() => setScriptReady(true)}
      />
      <div id={containerId} className={className} />
    </>
  )
}
