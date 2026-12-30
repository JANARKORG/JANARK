import {notFound} from 'next/navigation';
import Hub from '@/components/communication/Hub';
export const metadata={referrer:'no-referrer',robots:{index:false,follow:false}};
export default function Page(){
  if(process.env.NODE_ENV!=='development'||!process.env.JANARK_PARTICIPATION_DIR)notFound();
  return <Hub notifications/>;
}
