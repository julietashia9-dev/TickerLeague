/** Where the app finds its services. The address people sign in on is fixed before the first player. */
export const site = {
  service: process.env.NEXT_PUBLIC_SERVICE_URL ?? "http://localhost:8787",
  /** Stellar's smart accounts: code from their v0.8.0 release and their passkey verifier. */
  accountHash: "c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1",
  verifier: "CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F",
} as const;
