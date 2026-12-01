"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log the error server-side or to monitoring safely
    console.error("Global Error Caught:", error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 p-4 dark:bg-[#111113]">
      <div className="w-full max-w-md rounded-lg bg-white p-8 text-center dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
        <h2 className="mb-4 text-2xl font-bold text-zinc-900 dark:text-zinc-100">Something went wrong</h2>
        <p className="mb-6 text-sm text-zinc-500 dark:text-zinc-400">
          Unable to complete this operation. Please try again.
        </p>
        <button
          onClick={() => reset()}
          className="rounded-lg bg-blue-600 px-4 py-2 font-medium text-white transition hover:bg-blue-700"
        >
          Try again
        </button>
      </div>
    </div>
  );
}
