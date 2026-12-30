import {guardAnonymousWrite} from '@/lib/anti-bot';
import {handle} from '@/lib/communication/host';
export const dynamic='force-dynamic';
export function POST(req){return handle(req,guardAnonymousWrite)}
