declare global {
  const __SITE_ORIGIN__: string;
  const __AMPLIFY_BACKEND_URL__: string;
  const __AMPLIFY_BACKEND_PUBLISHABLE_KEY__: string;

  namespace App {
    interface Error {
      message: string;
    }

    interface Platform {
      env?: {
        API_INTERNAL_URL?: string;
        EDITORIAL_SESSION_SECRET?: string;
        COMMUNITY_IDENTITY_BRIDGE_SECRET?: string;
        AMPLIFY_BACKEND_URL?: string;
        AMPLIFY_BACKEND_PUBLISHABLE_KEY?: string;
        PUBLIC_AMPLIFY_BACKEND_URL?: string;
        PUBLIC_AMPLIFY_BACKEND_PUBLISHABLE_KEY?: string;
      };
    }

    interface Locals {
      amplifySession:
        import("@aws-amplifygen3/backend-client-js").AuthSession | null;
    }
  }
}

export {};
