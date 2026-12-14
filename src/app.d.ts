declare global {
  const __SITE_ORIGIN__: string;

  namespace App {
    interface Error {
      message: string;
    }
  }
}

export {};
