import Link from "next/link";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gray-50 px-4 text-center">
      <h1 className="text-3xl font-semibold text-gray-900">BookingBuddy</h1>
      <p className="mt-2 max-w-md text-gray-500">
        Appointment booking with automated WhatsApp reminders — cut no-shows for your
        salon or clinic.
      </p>
      <div className="mt-6 flex gap-3">
        <Link
          href="/login"
          className="rounded-md bg-emerald-600 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-700"
        >
          Log in
        </Link>
        <Link
          href="/register"
          className="rounded-md border border-gray-300 px-5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100"
        >
          Sign up
        </Link>
      </div>
    </div>
  );
}
