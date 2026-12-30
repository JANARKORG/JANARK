import Participation from "@/components/participation/Participation";
import { notFound } from "next/navigation";

export const dynamic = 'force-dynamic';
export const metadata = {referrer:'no-referrer',robots:{index:false,follow:false}};
export default async function Page({params}) {
  if(process.env.NODE_ENV!=='development'||!process.env.JANARK_PARTICIPATION_DIR)notFound();
  const {path=[]}=await params;
  if(path.length>2)notFound();
  return <Participation kind="communities" path={path} />;
}
