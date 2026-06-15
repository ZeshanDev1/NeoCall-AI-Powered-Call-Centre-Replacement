type GoogleCredentialResponse = { credential?: string }

type GoogleInitOptions = {
  clientId: string
  onCredential: (credential: string) => void | Promise<void>
}

let activeClientId: string | null = null

export function initGoogleSignIn({ clientId, onCredential }: GoogleInitOptions): boolean {
  if (typeof window === "undefined" || !window.google?.accounts?.id) {
    return false
  }

  if (activeClientId !== clientId) {
    window.google.accounts.id.initialize({
      client_id: clientId,
      callback: async (response: GoogleCredentialResponse) => {
        const credential = response?.credential
        if (credential) {
          await onCredential(credential)
        }
      },
    })
    activeClientId = clientId
  }

  return true
}

export function renderGoogleSignInButton(
  element: HTMLElement,
  options?: { width?: number }
): boolean {
  if (typeof window === "undefined" || !window.google?.accounts?.id) {
    return false
  }

  element.innerHTML = ""
  const width = options?.width ?? Math.max(240, Math.floor(element.getBoundingClientRect().width || 0))

  window.google.accounts.id.renderButton(element, {
    theme: "outline",
    size: "large",
    width,
    shape: "rectangular",
    logo_alignment: "left",
    text: "continue_with",
  })

  return true
}
