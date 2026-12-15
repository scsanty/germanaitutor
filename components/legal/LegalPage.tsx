import Link from 'next/link';
import Markdown from 'react-markdown';

// The Privacy and Impressum pages (Task 10). The text is the Owner's Markdown; react-markdown without a raw-HTML
// plugin never renders HTML (a <script> in the text comes out as plain text) and drops unsafe link protocols.
export function LegalPage({ markdown, backLabel }: { markdown: string; backLabel: string }) {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 py-8">
      <article className="flex flex-col gap-3 text-sm leading-relaxed [&_a]:underline [&_h1]:text-2xl [&_h1]:font-bold [&_h2]:mt-3 [&_h2]:text-lg [&_h2]:font-bold [&_ul]:list-disc [&_ul]:pl-5">
        <Markdown>{markdown}</Markdown>
      </article>
      <Link href="/" className="mt-6 inline-block min-h-11 text-sm underline">
        {backLabel}
      </Link>
    </div>
  );
}
