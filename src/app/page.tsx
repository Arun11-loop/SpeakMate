export default function Home() {
  return (
    <main className="flex min-h-screen items-center justify-center px-6 py-16">
      <section
        aria-labelledby="page-title"
        className="w-full max-w-2xl rounded-3xl border border-stone-200 bg-white p-8 shadow-sm sm:p-12"
      >
        <p className="mb-10 text-sm font-semibold tracking-[0.2em] text-orange-800 uppercase">
          SpeakMate
        </p>

        <h1
          id="page-title"
          className="max-w-xl text-4xl leading-tight font-semibold tracking-tight text-stone-950 sm:text-5xl"
        >
          From knowledge to expression. From assistance to independence.
        </h1>

        <p className="mt-6 max-w-lg text-lg leading-8 text-stone-600">
          A voice-first communication practice platform designed to help people
          speak for themselves.
        </p>

        <p className="mt-10 inline-flex items-center gap-3 rounded-full bg-orange-50 px-4 py-2 text-sm font-medium text-orange-950">
          <span aria-hidden="true" className="size-2 rounded-full bg-orange-700" />
          Development has started · Phase 1 foundation
        </p>
      </section>
    </main>
  );
}
