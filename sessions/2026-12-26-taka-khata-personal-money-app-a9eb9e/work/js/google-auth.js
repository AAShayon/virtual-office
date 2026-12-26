// Google sign-in (PRD sections 4 and 6). The access token lives only in the closure below.
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const EARLY_MS = 60_000;

const POPUP_ERRORS = {
  popup_failed_to_open: 'The Google sign-in window was blocked',
  popup_closed: 'The Google sign-in window was closed',
};

function fail(code, message) {
  return Object.assign(new Error(message), { code });
}

function loadGoogleScript() {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = resolve;
    script.onerror = () => {
      script.remove();
      reject(new Error('Script did not load'));
    };
    document.head.append(script);
  });
}

// `now` returns milliseconds, like Date.now.
export function createAuth({ clientId, hint, loadScript = loadGoogleScript, now = Date.now }) {
  let accessToken = '';
  let expiresAt = 0;

  const oauth2 = () => globalThis.google?.accounts?.oauth2;
  const valid = () => accessToken !== '' && now() < expiresAt - EARLY_MS;

  function askGoogle(google) {
    return new Promise((resolve, reject) => {
      try {
        google.initTokenClient({
          client_id: clientId,
          scope: SCOPE,
          prompt: '',
          ...(hint && { login_hint: hint }),
          callback: resolve,
          error_callback: (error) => reject(fail('auth', POPUP_ERRORS[error?.type] ?? 'Google sign-in failed')),
        }).requestAccessToken();
      } catch {
        reject(fail('auth', 'Google sign-in could not start'));
      }
    });
  }

  return {
    // Loads the Google script ahead of the click. Opens no window and never fails.
    async prepare() {
      if (oauth2()) return;
      try {
        await loadScript();
      } catch {
        // signIn() tries again and reports the error.
      }
    },

    // Call from a tap or click, otherwise the browser blocks the window.
    // No await may come before askGoogle() when the script is already loaded.
    async signIn() {
      if (!clientId) throw fail('auth', 'No Google client ID is set');
      if (!oauth2()) {
        try {
          await loadScript();
        } catch {
          throw fail('network', 'Google sign-in did not load');
        }
      }
      const google = oauth2();
      if (!google) throw fail('network', 'Google sign-in did not load');

      const response = await askGoogle(google);
      if (response?.error || !response?.access_token) throw fail('auth', 'Google sign-in was refused');
      if (!google.hasGrantedAllScopes(response, SCOPE)) {
        throw fail('auth', 'Permission for the Google Sheet was not given');
      }
      accessToken = response.access_token;
      expiresAt = now() + Number(response.expires_in) * 1000;
    },

    token() {
      if (!valid()) throw fail('auth', 'Sign in to Google again');
      return accessToken;
    },

    valid,

    // Forgets the token. The permission itself stays, so the next sign-in finds the same sheet.
    signOut() {
      accessToken = '';
      expiresAt = 0;
    },
  };
}
