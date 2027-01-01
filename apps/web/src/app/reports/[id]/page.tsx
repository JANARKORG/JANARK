import { RichText, Backlinks } from "@/components/communication/Editor";
import { PostDetail, PostTitle } from "@/components/PostDetail";
import { hasLinkedAuthor } from "@/lib/identity";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { AdSlot } from "@/components/ads/AdSlot";
import { ReportActions } from "@/components/ReportActions";
import { ReportOwnControls } from "@/components/ReportOwnControls";
import { AuthorLink } from "@/components/AuthorLink";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const report = await prisma.citizenReport.findUnique({ where: { id }, omit: { topicTagsJson: true } });
  return { title: report && await hasLinkedAuthor(report) ? report.title : "Report" };
}

export default async function ReportDetailPage({ params }: Props) {
  const { id } = await params;
  const report = await prisma.citizenReport.findUnique({ where: { id }, omit: { topicTagsJson: true } });
  if (!report || !await hasLinkedAuthor(report)) notFound();

  const locationLabel = [
    report.village,
    report.town,
    report.city,
    report.block,
    report.district,
    report.state,
    report.country,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <PostDetail category="Citizen report">
      <p className="mt-2 text-xs font-medium text-muted">
        {report.type} · {report.locationLevel} · {locationLabel}
      </p>
      <PostTitle>
        {report.title}
      </PostTitle>
      <p className="mt-3 text-sm text-muted [&_a]:font-semibold [&_a]:text-navy">
        <AuthorLink anonId={report.authorAnonId} label={report.authorLabel} /> ·{" "}
        {report.createdAt.toISOString().slice(0, 10)}
      </p>
      <ReportOwnControls
        id={report.id}
        authorAnonId={report.authorAnonId}
        title={report.title}
        body={report.body}
      />
      <p className="mt-5 whitespace-pre-wrap text-base leading-relaxed text-navy/90">
        <RichText formatted text={report.body}/></p>
      <Backlinks kind="report" id={report.id}/>
      {report.mediaUrl ? (
        <div className="mt-4 overflow-hidden rounded-lg bg-navy/5">
          {report.mediaType === "video" ? (
            <video
              src={report.mediaUrl}
              controls
              playsInline
              className="max-h-[28rem] w-full object-contain"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={report.mediaUrl}
              alt=""
              className="max-h-[28rem] w-full object-contain"
              loading="lazy"
              referrerPolicy="no-referrer"
            />
          )}
        </div>
      ) : null}
      <p className="mt-4 rounded-lg bg-cream px-4 py-3 text-xs leading-relaxed text-muted">
        Non-binding citizen signal. Not a police FIR. For emergencies, contact
        local authorities.
      </p>
      <div className="mt-4 border-t border-line pt-2">
        <ReportActions reportId={report.id} />
      </div>
      <AdSlot placement="post-bottom" className="share-ad" />
    </PostDetail>
  );
}
