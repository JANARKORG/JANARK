import { RichText, Backlinks } from "@/components/communication/Editor";
import { PostDetail, PostTitle } from "@/components/PostDetail";
import { cache } from "react";
import { linkedCards, publicSource } from "@/lib/linked-cards";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AdSlot } from "@/components/ads/AdSlot";
import { AuthorLink } from "@/components/AuthorLink";
import { FeedEngage } from "@/components/FeedEngage";
import { FeedOwnControls } from "@/components/FeedOwnControls";
import { connectMongo } from "@/lib/mongo";
import { FeedPost } from "@/lib/mongo-models";
import { portalHref } from "@/lib/paths";
import { isPublicPostId, publicPostHref } from "@/lib/public-id";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

type Props = { params: Promise<{ publicId: string }> };

const MONGO_ID_RE = /^[a-f0-9]{24}$/i;

const lookup = cache(publicSource);

async function findPost(key: string) {
  await connectMongo();
  const post = isPublicPostId(key)
    ? await FeedPost.findOne({ publicId: key }).lean()
    : MONGO_ID_RE.test(key) ? await FeedPost.findById(key).lean() : null;
  return post && (await linkedCards([post]))(post) ? post : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { publicId } = await params;
  const source = isPublicPostId(publicId) ? await lookup(publicId) : undefined;
  const post = source === undefined ? await findPost(publicId) : source;
  return { title: post?.title ? String(post.title) : "Post" };
}

export default async function PublicPostPage({ params }: Props) {
  const { publicId: key } = await params;
  if (isPublicPostId(key)) {
    const source = await lookup(key);
    if (source === null) notFound();
    if (source) redirect(portalHref(source.href));
  }
  const post = await findPost(key);
  if (!post) notFound();

  const href = String(post.href ?? "");
  const displayId =
    (typeof post.publicId === "string" && post.publicId) ||
    (isPublicPostId(key) ? key : String(post._id));

  // Canonicalize: legacy /feed links → stay on discussion view; typed posts redirect.
  if (href && !href.startsWith("/p/") && !href.startsWith("/feed")) {
    redirect(portalHref(href));
  }

  // Prefer shareable public id URL when we have one but were opened by mongo id.
  if (
    typeof post.publicId === "string" &&
    post.publicId &&
    key !== post.publicId &&
    MONGO_ID_RE.test(key)
  ) {
    redirect(portalHref(publicPostHref(post.publicId)));
  }

  const mediaUrl = post.mediaUrl ? String(post.mediaUrl) : null;
  const mediaType = post.mediaType ? String(post.mediaType) : null;
  const body =
    typeof post.body === "string" && post.body.trim()
      ? post.body
      : String(post.excerpt ?? "");

  return (
    <PostDetail category="Public post">
      <p className="font-mono text-xs text-muted">{displayId}</p>
      <p className="mt-2 text-xs uppercase tracking-wider text-muted">
        {String(post.type)}
        {post.meta ? ` · ${String(post.meta)}` : ""}
      </p>
      <PostTitle>
        {String(post.title)}
      </PostTitle>
      {post.authorAnonId || post.author ? (
        <p className="mt-3 text-sm text-muted [&_a]:font-semibold [&_a]:text-navy">
          <AuthorLink
            anonId={post.authorAnonId ? String(post.authorAnonId) : null}
            label={post.author ? String(post.author) : "Citizen"}
          />
        </p>
      ) : null}
      <FeedOwnControls
        id={String(post._id)}
        authorAnonId={post.authorAnonId ? String(post.authorAnonId) : null}
        title={String(post.title)}
        body={body}
      />
      <p className="mt-5 whitespace-pre-wrap text-base leading-relaxed text-navy/90">
        <RichText formatted text={body}/>
      </p>
<Backlinks kind="discussion" id={displayId}/>
      {mediaUrl ? (
        <div className="mt-4 overflow-hidden rounded-lg bg-navy/5">
          {mediaType === "video" ? (
            <video
              src={mediaUrl}
              controls
              playsInline
              preload="metadata"
              className="max-h-[28rem] w-full object-contain"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={mediaUrl}
              alt=""
              className="max-h-[28rem] w-full object-contain"
              loading="lazy"
              referrerPolicy="no-referrer"
            />
          )}
        </div>
      ) : null}
      <div className="mt-4 border-t border-line pt-2">
        <FeedEngage compact={false}
          post={{
            id: String(post._id),
            publicId:
              typeof post.publicId === "string" ? post.publicId : null,
            type: String(post.type),
            title: String(post.title),
            href: href.startsWith("/feed")
              ? `/p/${displayId}`
              : href || `/p/${displayId}`,
            refId: post.refId ? String(post.refId) : null,
            tags: Array.isArray(post.tags) ? post.tags.map(String) : [],
          }}
        />
      </div>
      <AdSlot placement="post-bottom" className="share-ad" />
    </PostDetail>
  );
}
