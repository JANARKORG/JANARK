import Link from "next/link";
import { portalHref } from "@/lib/paths";
import { postTypes } from "./civic-post-types";
import { IconFlag, IconMapPin, IconFileText, IconBallot, IconComment, IconMegaphone, IconSharePost, IconImage } from "./Icons";

const icons = {Issue: IconFlag, Report: IconMapPin, Petition: IconFileText, Vote: IconBallot,
  Discussion: IconComment, Notice: IconMegaphone, Share: IconSharePost, Meme: IconImage};

type Kind = typeof postTypes[number]["label"];

export function PostTypePicker({current, busy, draftNote, onSwitch}:{
  current: Kind;
  busy: boolean;
  draftNote: string | null;
  onSwitch?: (index: number) => boolean;
}) {
  return <nav aria-label="Post type" className="post-types">
    {postTypes.map(({path,label},i)=>{
      const Icon=icons[label];
      return <Link key={path} href={portalHref(path)} aria-current={label===current?"page":undefined}
        aria-disabled={busy || undefined}
        onClick={e=>{
          if(label===current || busy){e.preventDefault();return}
          if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
          if(draftNote?.includes("not saved") && !confirm("This draft could not be saved. Leave anyway?")){e.preventDefault();return}
          if(onSwitch && !onSwitch(i))e.preventDefault();
        }}><Icon className="size-5"/>{label}</Link>
    })}
  </nav>;
}
