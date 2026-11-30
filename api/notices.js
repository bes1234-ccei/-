// Discovery only: Google News RSS indexes public news and notices imperfectly.
// All items are unverified leads. Never represent publication date as application deadline.
const QUERIES = [
  '"주관기관 모집" (창업 OR 기업 OR 투자)',
  '"운영기관 모집" (창업 OR 바이오 OR 스타트업)',
  '"수행기관 모집" (창업 OR 사업화)',
  '"창업지원" "위탁운영" 공고',
  '"창업" "수탁기관" 모집'
];
function decode(t='') {return t.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,'$1').replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/<[^>]*>/g,'').trim()}
function tag(s,n){const m=s.match(new RegExp('<'+n+'(?:\\s[^>]*)?>([\\s\\S]*?)<\\/'+n+'>','i'));return m?decode(m[1]):''}
function parse(xml){return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m=>{const x=m[1];return {title:tag(x,'title'),url:tag(x,'link'),source:tag(x,'source')||'Google News 검색',publishedAt:tag(x,'pubDate'),deadline:'',eligibility:'미확인',verified:false,description:tag(x,'description'),type:'자동발견'};}).filter(x=>x.title&&/^https?:\/\//.test(x.url))}
module.exports = async function handler(req,res){
 res.setHeader('Cache-Control','s-maxage=1800, stale-while-revalidate=3600');
 try{
  const settled=await Promise.allSettled(QUERIES.map(async q=>{
   const u='https://news.google.com/rss/search?q='+encodeURIComponent(q+' when:30d')+'&hl=ko&gl=KR&ceid=KR:ko';
   const r=await fetch(u,{headers:{'User-Agent':'Mozilla/5.0 ICCE-notice-discovery/1.0'},signal:AbortSignal.timeout(9500)});
   if(!r.ok)throw Error('rss '+r.status);return parse(await r.text());
  }));
  const successes=settled.filter(x=>x.status==='fulfilled');
  if(!successes.length)return res.status(503).json({notices:[],error:'공개 검색 피드를 불러오지 못했습니다. 원문 채널에서 직접 확인하거나 CSV를 등록하세요.'});
  const map=new Map();successes.flatMap(x=>x.value).forEach(n=>{let key=n.title.toLowerCase().replace(/\s+/g,'');if(!map.has(key))map.set(key,n)});
  const notices=[...map.values()].sort((a,b)=>new Date(b.publishedAt)-new Date(a.publishedAt)).slice(0,100);
  res.status(200).json({notices,fetchedAt:new Date().toISOString(),warning:'공개 RSS 검색으로 발견된 후보입니다. 접수 중 여부·마감일·기관 신청자격을 공식 공고문으로 반드시 검증하세요.',partial:successes.length<QUERIES.length});
 }catch(e){res.status(503).json({notices:[],error:String(e.message||e)})}
}
