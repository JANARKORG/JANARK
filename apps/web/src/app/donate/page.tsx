import { ReportButton } from "@/components/ReportButton";

export const metadata = { title: "Support Janark", referrer: "no-referrer" as const };

export default function DonatePage() {
  return (
    <article className="mx-auto max-w-2xl space-y-8 px-5 py-8 leading-relaxed text-navy [&_h2]:mb-3 [&_h2]:font-display [&_h2]:text-2xl [&_p+p]:mt-3 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-5 [&_ul]:marker:text-amber">
      <header>
        <h1 className="mb-3 font-display text-4xl">Support Janark</h1>
        <p className="font-semibold">Independent civic participation. Powered by the community.</p>
        <p>Janark is an open-source, independent and non-partisan civic participation platform built to make citizens’ voices heard.</p>
        <p>Reading, posting, reporting issues, signing petitions, voting and participating in discussions will remain free.</p>
        <p>Building and maintaining a secure, reliable and accessible civic platform requires resources. Your support can help sustain Janark and keep it accessible to everyone.</p>
      </header>
      <section className="border-l-2 border-amber bg-cream px-4 py-4">
        <h2>Financial contributions are not yet open</h2>
        <p>We are currently finalising our legal, financial and governance framework.</p>
        <p>Until this process is complete, Janark will not accept financial contributions. <strong>Please do not transfer money to any individual or account claiming to represent Janark.</strong></p>
        <p>The legal recipient, eligibility requirements, contribution limits, disclosure thresholds and refund policy will be published before contributions open.</p>
      </section>
      <section>
        <h2>Ways to support Janark</h2>
        <ul>
          <li><strong>Voluntary contributions</strong> — Once contributions open, help cover operational and infrastructure expenses.</li>
          <li><strong>Open-source contributions</strong> — Contribute code, documentation, translations, accessibility improvements and security enhancements.</li>
          <li><strong>Community volunteering</strong> — Help strengthen civic awareness and community participation.</li>
          <li><strong>Feedback and suggestions</strong> — Help improve the platform by sharing ideas and reporting problems.</li>
        </ul>
      </section>
      <section>
        <h2>How contributions will be used</h2>
        <ul>
          <li>Hosting and infrastructure</li>
          <li>Platform development and maintenance</li>
          <li>Content moderation</li>
          <li>Security and data protection</li>
          <li>Accessibility and multilingual support</li>
          <li>Legal and regulatory compliance</li>
        </ul>
      </section>
      <section>
        <h2>Our commitment to independence</h2>
        <p>Janark does not offer paid advertising, preferential visibility or commercial sponsorship opportunities.</p>
        <p>Financial contributions never influence content rankings, search results, trending topics, voting outcomes, petitions, moderation decisions or platform governance.</p>
        <p>Contributors receive no special privileges, badges or access to citizen data.</p>
        <p>Janark does not accept funding from political parties, candidates or organisations seeking to influence civic participation.</p>
      </section>
      <section>
        <h2>Transparency and accountability</h2>
        <p className="mb-3">Janark is committed to publishing the following information.</p>
        <ul>
          <li>Monthly contribution summaries</li>
          <li>Annual income and expenditure reports</li>
          <li>Funding sources, subject to published privacy and disclosure requirements</li>
          <li>Material conflicts of interest</li>
          <li>Financial governance and accountability measures</li>
        </ul>
      </section>
      <section>
        <h2>Privacy</h2>
        <p>Contributor information will remain separate from citizen profiles, anonymous IDs, voting records and civic activities.</p>
        <p>Personal information will never be sold or used for political profiling.</p>
      </section>
      <section className="border-t border-line pt-4">
        <h2>Raise a concern</h2>
        <p>The moderation form requires sign-in. Please leave out payment details and personal identifiers.</p>
        <ReportButton showLabel targetType="donation" targetId="policy" label="a donation concern" className="mt-2 min-h-11" />
      </section>
      <p className="font-display text-xl font-semibold">Support the platform. Never control the conversation.</p>
    </article>
  );
}
