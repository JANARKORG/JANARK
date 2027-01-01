import { RichText, Backlinks } from "@/components/communication/Editor";
import { PostDetail, PostTitle } from "@/components/PostDetail";
import { AuthorLink } from "@/components/AuthorLink";
import { civicAuthorsReady } from "@/lib/identity";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { mapProposal } from "@/lib/services";
import { AdSlot } from "@/components/ads/AdSlot";
import { VoteForm } from "@/components/VoteForm";
import { NonBindingLabel } from "@/components/Ui";
import { EngageBar } from "@/components/EngageBar";
import { MediaViewer } from "@/components/MediaViewer";
import { portalHref } from "@/lib/paths";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const proposal = await prisma.proposal.findUnique({ where: { id } });
  return { title: proposal?.title ?? "Vote" };
}

export default async function VotePage({ params }: Props) {
  const { id } = await params;
  const row = await prisma.proposal.findUnique({ where: { id } });
  if (!row) notFound();
  const byline = await civicAuthorsReady()
    ? await prisma.proposalAuthor.findUnique({ where: { proposalId: row.id } }) : null;
  const proposal = mapProposal(row);

  const others = await prisma.proposal.findMany({
    where: { id: { not: id } },
    orderBy: { totalVotes: "desc" },
    take: 8,
  });

  return (
    <PostDetail category="Reform vote">
      <PostTitle>{proposal.title}</PostTitle>
      {byline && <p className="mt-3 text-sm font-semibold [&_a]:text-navy"><AuthorLink anonId={byline.anonId} /></p>}
      <NonBindingLabel className="mt-3" />

      <p className="mt-4 text-base leading-relaxed text-navy/90">
        <RichText formatted text={proposal.description}/></p>
      <Backlinks kind="vote" id={proposal.id}/>

      {proposal.mediaUrl ? (
        <div className="mt-4 overflow-hidden rounded-lg bg-navy/5">
          <MediaViewer
            url={proposal.mediaUrl}
            mediaType={proposal.mediaType}
            alt={proposal.title}
          />
        </div>
      ) : null}

      <section className="mt-5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">
          Benefits
        </h2>
        <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
          {proposal.benefits.map((b) => (
            <li
              key={b}
              className="rounded-md bg-navy/5 px-2.5 py-1 text-sm text-navy"
            >
              {b}
            </li>
          ))}
        </ul>
      </section>

      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-success">
            Arguments for
          </h2>
          <ul className="mt-3 space-y-2">
            {proposal.argumentsFor.map((a) => (
              <li key={a} className="text-sm text-navy/90">
                · {a}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-danger">
            Arguments against
          </h2>
          <ul className="mt-3 space-y-2">
            {proposal.argumentsAgainst.map((a) => (
              <li key={a} className="text-sm text-navy/90">
                · {a}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {proposal.issueSlug && (
        <p className="mt-6 text-sm">
          <Link
            href={portalHref(`/issues/${proposal.issueSlug}`)}
            className="inline-flex rounded-md bg-amber/15 px-3 py-2 font-semibold text-link hover:underline"
          >
            View related issue →
          </Link>
        </p>
      )}

      <div className="mt-6 rounded-xl border border-line bg-cream p-4 sm:p-5">
        <VoteForm proposal={proposal} />
      </div>

      <section className="mt-7 border-t border-line pt-5">
        <h2 className="font-display text-2xl font-semibold tracking-tight text-navy">Discussion</h2>
        <p className="mt-2 text-sm text-muted">
          Separate from the formal poll above — upvote, downvote, comment, and
          reply as anonymity IDs.
        </p>
        <div className="mt-6">
          <EngageBar detail
            targetType="proposal"
            targetId={proposal.id}
            sharePath={`/vote/${proposal.id}`}
            shareTitle={proposal.title}
            shareText={`${proposal.title} — discuss on Janark`}
          />
        </div>
      </section>

      <section className="mt-7 border-t border-line pt-5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-navy">Other open votes</h2>
          <Link href={portalHref("/vote/new")} className="text-sm text-link hover:underline">
            Create vote
          </Link>
        </div>
        <ul className="mt-3 space-y-2">
          {others.map((p) => (
            <li key={p.id}>
              <Link
                href={portalHref(`/vote/${p.id}`)}
                className="text-sm text-muted hover:text-link"
              >
                {p.title}
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <AdSlot placement="post-bottom" className="share-ad" />
    </PostDetail>
  );
}
