declare global {
  const __SITE_ORIGIN__: string;

  namespace App {
    interface Error {
      message: string;
    }

    interface Platform {
      env?: {
        API_INTERNAL_URL?: string;
        EDITORIAL_SESSION_SECRET?: string;
      };
    }
  }
}

export {};
