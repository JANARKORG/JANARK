import { PetitionText, Backlinks } from "@/components/communication/Editor";
import { PostDetail, PostTitle } from "@/components/PostDetail";
import { hasLinkedAuthor } from "@/lib/identity";
import { capabilities } from "@/lib/capabilities";
import { petitions } from "@/lib/petition-policy";
import { petitionVersionId } from "@/lib/public-demand";
import { petitionFields, petitionVersionsAvailable } from "@/lib/petition-read";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { AdSlot } from "@/components/ads/AdSlot";
import { DemandActions } from "@/components/DemandActions";
import { PetitionOwnControls } from "@/components/PetitionOwnControls";
import { AuthorLink } from "@/components/AuthorLink";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const demand = await prisma.publicDemand.findUnique({ where: { id }, select: { title: true, authorHash: true, authorAnonId: true } });
  return { title: demand && await hasLinkedAuthor(demand) ? demand.title : "Petition" };
}

export default async function PetitionDetailPage({ params }: Props) {
  const { id } = await params;
  const versioned = await petitionVersionsAvailable();
  const demand = await prisma.publicDemand.findUnique({ where: { id }, select: petitionFields(versioned) });
  if (!demand || !await hasLinkedAuthor(demand)) notFound();

  const locationLabel = [
    demand.village,
    demand.town,
    demand.city,
    demand.block,
    demand.district,
    demand.state,
    demand.country,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <PostDetail category="Petition">
      <p className="mt-2 text-xs font-medium text-muted">
        {demand.status} · {demand.locationLevel} · {locationLabel}
      </p>
      <PostTitle>
        {demand.title}
      </PostTitle>
      <p className="mt-4 border-l-[3px] border-amber bg-cream p-4 font-display text-lg font-semibold leading-snug text-navy">
        Ask: {demand.ask}
      </p>
      <p className="mt-3 text-sm text-muted [&_a]:font-semibold [&_a]:text-navy">
        Target: {demand.target}
        {demand.targetDetail ? ` — ${demand.targetDetail}` : ""} ·{" "}
        <AuthorLink anonId={demand.authorAnonId} label={demand.authorLabel} /> ·{" "}
        {demand.createdAt.toISOString().slice(0, 10)}
      </p>
      {capabilities().features.petitions && versioned && demand.revision && petitions.ownerClose.from.includes(demand.status) && <PetitionOwnControls
        key={demand.revision}
        versionId={petitionVersionId(id, demand.revision)}
        editable={demand.supportCount === 0 && petitions.unsignedChanges.includes(demand.status)}
        id={demand.id}
        authorAnonId={demand.authorAnonId}
        title={demand.title}
        ask={demand.ask}
        body={demand.body}
      />}
      <p className="mt-5 whitespace-pre-wrap text-base leading-relaxed text-navy/90">
        <PetitionText text={demand.body}/></p>
      <Backlinks kind="petition" id={demand.id}/>
      {demand.mediaUrl ? (
        <div className="mt-4 overflow-hidden rounded-lg bg-navy/5">
          {demand.mediaType === "video" ? (
            <video
              src={demand.mediaUrl}
              controls
              playsInline
              className="max-h-[28rem] w-full object-contain"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={demand.mediaUrl}
              alt=""
              className="max-h-[28rem] w-full object-contain"
              loading="lazy"
            />
          )}
        </div>
      ) : null}
      <p className="mt-4 rounded-lg bg-cream px-4 py-3 text-xs leading-relaxed text-muted">
        Non-binding petition. Sign with full name, ZIP / postal code, and
        verified phone for geographic relevance. Upvote and comment as your
        anonymity ID — phone number is never shown publicly.
      </p>
      <div className="mt-6">
        <DemandActions key={demand.status} demandId={demand.id} supportCount={demand.supportCount} />
      </div>
      <AdSlot placement="post-bottom" className="share-ad" />
    </PostDetail>
  );
}
