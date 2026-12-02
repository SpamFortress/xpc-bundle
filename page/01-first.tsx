import{Page,Section,Text,Callout,Select,Input,Button,Toggle,Table,Rows,Properties,Status,Segmented,Floating,BackToTop,TextLink,useState,useMemo,useEffect,useGrokTheme,} from"grok/canvas";import type{CSSProperties,SegmentedOption} from"grok/canvas";type Step="signin"|"archive"|"pick"|"review"|"run";type HomePhase="choose"|"grabbing"|"waiting"|"ready"|"manual";type RunPhase="idle"|"running"|"done";/*@A*/
//~@@0@@
/*@@A*//*@B*/
//^@@1@@
/*@@B*//*@A*/
//~@@2@@
/*@@A*/type PostType="post"|"reply"|"repost"|"quote";type TimeMode="none"|"all"|"older"|"years";type MediaKind="photo"|"video"|"animated_gif";type QAId="everything"|"oldest"|"era"|"replies"|"reposts"|"best";/*@A*/
//~@@3@@
/*@@A*/type PageTone="info"|"warn"|"error"|"ok";type PageStatus={tone:PageTone;lead:string;text:string};const START_PHASE:HomePhase="choose";const START_RUN:RunPhase="idle";const SIGNED_IN_HANDLE:string="";const PAGE_ID:string="000000000000";/*@B*/
//^@@4@@
/*@@B*//*@A*/
//~@@5@@
/*@@A*//*@B*/
//^@@6@@
/*@@B*/const PAGE_STATUS:PageStatus|null=null;const PICK_BUILT:boolean=false/*@A*/
//~@@7@@
/*@@A*/;const ALL_BUILT:boolean=false/*@B*/
//^@@8@@
/*@@B*/;const BUILD_DONE:boolean=false/*@B*/
//^@@9@@
/*@@B*/;const BUILD_STARTED_MS:number=0;const BUILD_ETA_MIN:number=10;const OPEN_STEP:Step|""="";const LOAD_STARTED_MS:number=0;const LOAD_ETA_SEC:number=0;const LAST_CHECKED_MS:number=0;/*@B*/
//^@@10@@
/*@@B*/type Post={id:string;daysAgo:number;type:PostType;likes:number;replies:number;text:string;summary:string;media:boolean;gif?:boolean;mediaKind?:MediaKind;replyTo?:string;inReplyToId?:string;mentions?:boolean;extraMentions?:boolean;thread?:string;profilePin?:boolean;community?:boolean;repostOf?:string;quoteOf?:string;selfReply?:boolean;};type Rules={timeMode:TimeMode;olderDays:number;yearFrom:number;yearTo:number;protectDays:number;posts:boolean;replies:boolean;reposts:boolean;quotes:boolean;community:boolean;mediaPhotos:boolean;mediaVideos:boolean;mediaGifs:boolean;mediaText:boolean;postsLikesMax:number;repliesLikesMax:number;repliesMax:number;deleteWords:string[];keepWords:string[];replyHandles:string[];olderDate:string;protectDate:string;repostOf:string;topic:string;skipMentions:boolean;keepThreads:boolean;keepProfilePin:boolean;keepMedia:boolean;selfReplies:boolean;deleteSlurs:boolean;};/*@A*/
//~@@11@@
/*@@A*//*@B*/
//^@@12@@
/*@@B*//*@A*/
//~@@13@@
/*@@A*/ /*@A*/
//~@@14@@
/*@@A*/ /*@A*/
//~@@15@@
/*@@A*/ /*@A*/
//~@@16@@
/*@@A*/ /*@A*/
//~@@17@@
/*@@A*/ /*@A*/
//~@@18@@
/*@@A*/ /*@A*/
//~@@19@@
/*@@A*/ /*@A*/
//~@@20@@
/*@@A*/ /*@A*/
//~@@21@@
/*@@A*/ /*@A*/
//~@@22@@
/*@@A*/ /*@A*/
//~@@23@@
/*@@A*/ /*@A*/
//~@@24@@
/*@@A*/ /*@A*/
//~@@25@@
/*@@A*/ /*@A*/
//~@@26@@
/*@@A*/ /*@B*/
//^@@27@@
/*@@B*/ /*@A*/
//~@@28@@
/*@@A*/ /*@B*/
//^@@29@@
/*@@B*/ /*@A*/
//~@@30@@
/*@@A*/ /*@A*/
//~@@31@@
/*@@A*/function lastCheckedLabel(ms:number):string{if(ms<=0)return"";const d=new Date(ms);return d.toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});} /*@A*/
//~@@32@@
/*@@A*/ /*@A*/
//~@@33@@
/*@@A*/ /*@A*/
//~@@34@@
/*@@A*/ /*@A*/
//~@@35@@
/*@@A*/ /*@A*/
//~@@36@@
/*@@A*/ /*@B*/
//^@@37@@
/*@@B*/ function handleOf(s:string):string{return s.replace(/^@/,"").trim().toLowerCase();} /*@A*/
//~@@38@@
/*@@A*/ /*@A*/
//~@@39@@
/*@@A*/ /*@A*/
//~@@40@@
/*@@A*/ /*@A*/
//~@@41@@
/*@@A*/ /*@A*/
//~@@42@@
/*@@A*/ /*@A*/
//~@@43@@
/*@@A*/ /*@A*/
//~@@44@@
/*@@A*/ /*@B*/
//^@@45@@
/*@@B*/ /*@B*/
//^@@46@@
/*@@B*/ const POOL:Post[]=[];const LOADED_RULES:Rules|null=null;const LOADED_QA:QAId|""="";const LOADED_KEPT:string[]=[];/*@A*/
//~@@47@@
/*@@A*/const LOADED_FAILED:Array<{id:string;reason:string}>=[];/*@B*/
//^@@48@@
/*@@B*/type LoadedTotals={scanned:number;matched:number;kept:number;noDate:number;fastCount:number;byType:Array<[string,string,string]>};const LOADED_TOTALS:LoadedTotals|null=null;/*@B*/
//^@@49@@
/*@@B*//*@A*/
//~@@50@@
/*@@A*//*@B*/
//^@@51@@
/*@@B*/const BASE:Rules={timeMode:"none",olderDays:365,olderDate:"",yearFrom:0,yearTo:0,protectDays:0,protectDate:"",posts:false,replies:false,reposts:false,quotes:false,community:false,mediaPhotos:false,mediaVideos:false,mediaGifs:false,mediaText:false,postsLikesMax:-1,repliesLikesMax:-1,repliesMax:-1,deleteWords:[],keepWords:[],replyHandles:[],repostOf:"",topic:"",skipMentions:false,keepThreads:false,keepProfilePin:true,keepMedia:false,selfReplies:false,deleteSlurs:false,};/*@A*/
//~@@52@@
/*@@A*/ /*@A*/
//~@@53@@
/*@@A*/ /*@A*/
//~@@54@@
/*@@A*/ /*@B*/
//^@@55@@
/*@@B*/ /*@A*/
//~@@56@@
/*@@A*/ /*@A*/
//~@@57@@
/*@@A*/ /*@A*/
//~@@58@@
/*@@A*/ /*@A*/
//~@@59@@
/*@@A*/ /*@A*/
//~@@60@@
/*@@A*/ /*@A*/
//~@@61@@
/*@@A*/ /*@A*/
//~@@62@@
/*@@A*/ /*@A*/
//~@@63@@
/*@@A*/ /*@A*/
//~@@64@@
/*@@A*/ /*@A*/
//~@@65@@
/*@@A*/ /*@A*/
//~@@66@@
/*@@A*/ /*@A*/
//~@@67@@
/*@@A*/ /*@A*/
//~@@68@@
/*@@A*/ /*@A*/
//~@@69@@
/*@@A*/ const STEP_META:Record<Step,{n:number;label:string;heading:string;hint:string}>={signin:{n:1,label:"Sign in",heading:"Sign in to X",hint:"You sign in once, yourself, in the bot's own browser. The bot never sees your password."},archive:{n:2,label:"Archive",heading:"Get your archive",hint:"X emails the file in about 1–3 days, and the bot loads it for you."},pick:{n:3,label:"Pick",heading:"Pick what goes",hint:"Start with a quick cleanup or set your own rules."},review:{n:4,label:"Review",heading:"Review your cleanup",hint:"Check the totals, pick Free or Fast, download the list, then approve once."},run:{n:5,label:"Run",heading:"Running",hint:"It runs on its own at X's pace. You can close this."},};/*@A*/
//~@@70@@
/*@@A*/ /*@A*/
//~@@71@@
/*@@A*/ /*@A*/
//~@@72@@
/*@@A*/ /*@A*/
//~@@73@@
/*@@A*/ /*@A*/
//~@@74@@
/*@@A*/ /*@A*/
//~@@75@@
/*@@A*/ function memoMap():Record<string,string>{const w=window as unknown as{__xpcMemo?:Record<string,string>};if(!w.__xpcMemo)w.__xpcMemo={};return w.__xpcMemo;} function memoGet(key:string):string{const v=memoMap()[key];return typeof v==="string"?v:"";} function memoSet(key:string,value:string):void{memoMap()[key]=value;} export default function App(){const theme=useGrokTheme();/*@A*/
//~@@76@@
/*@@A*/const _s3:CSSProperties={fontSize:16,fontWeight:650,color:theme.text.primary};const _s4:CSSProperties={fontSize:14,color:theme.text.secondary};/*@A*/
//~@@77@@
/*@@A*/const _s8:CSSProperties={fontSize:14,color:theme.text.secondary,lineHeight:1.5};/*@B*/
//^@@78@@
/*@@B*/const _s10:CSSProperties={display:"flex",flexDirection:"column",gap:8};/*@A*/
//~@@79@@
/*@@A*/const _s12:CSSProperties={fontSize:13,color:theme.text.tertiary};const _s13:CSSProperties={minWidth:0};const pool=POOL;const stepKey=`xpc-step-${PAGE_ID}`;const stepAllowed=(id:Step):boolean=>{if(id==="signin"||id==="archive")return true;if(id==="pick")return PICK_BUILT&&START_PHASE==="ready";if(id==="review")return ALL_BUILT&&START_PHASE==="ready";if(id==="run")return START_RUN!=="idle";return false;};const[step,setStep]=useState<Step>(()=>{const wanted:Step|""=OPEN_STEP==="signin"||OPEN_STEP==="archive"||OPEN_STEP==="pick"||OPEN_STEP==="review"||OPEN_STEP==="run"?OPEN_STEP:PAGE_ID!=="000000000000"?(memoGet(stepKey)as Step|""):"";if(wanted&&stepAllowed(wanted))return wanted;if(wanted==="pick"||wanted==="review"||wanted==="run")return"archive";return"signin";});useEffect(()=>{if(PAGE_ID!=="000000000000")memoSet(stepKey,step);},[step]);const[phase,setPhase]=useState<HomePhase>(START_PHASE);const[runPhase,setRunPhase]=useState<RunPhase>(START_RUN);const[rules,setRules]=useState<Rules>(LOADED_RULES||BASE);const[activeQA,setActiveQA]=useState<QAId|"">(LOADED_QA);/*@A*/
//~@@80@@
/*@@A*/const[pins,setPins]=useState<string[]>(LOADED_KEPT);/*@A*/
//~@@81@@
/*@@A*//*@B*/
//^@@82@@
/*@@B*//*@A*/
//~@@83@@
/*@@A*//*@B*/
//^@@84@@
/*@@B*//*@A*/
//~@@85@@
/*@@A*//*@B*/
//^@@86@@
/*@@B*//*@A*/
//~@@87@@
/*@@A*//*@B*/
//^@@88@@
/*@@B*//*@A*/
//~@@89@@
/*@@A*/const[likesLast,setLikesLast]=useState({posts:5,replies:5});/*@B*/
//^@@90@@
/*@@B*/const[recentOnly,setRecentOnly]=useState(false);/*@B*/
//^@@91@@
/*@@B*/const[narrow,setNarrow]=useState(false);const[buildNow,setBuildNow]=useState(()=>Date.now());const initialLoad=(()=>{const active=START_PHASE!=="ready"&&LOAD_STARTED_MS>0;const elapsed=active?Math.max(0,Date.now()-LOAD_STARTED_MS):0;const total=Math.max(0,LOAD_ETA_SEC)*1000;const pct=START_PHASE==="ready"?100:active&&total>0?Math.min(95,(elapsed/total)*100):0;return{pct,remain:Math.max(0,total-elapsed)};})();const[loadPctHold,setLoadPctHold]=useState(initialLoad.pct);const[loadRemainHold,setLoadRemainHold]=useState(initialLoad.remain);useEffect(()=>{if(BUILD_DONE&&!(LOAD_STARTED_MS>0&&START_PHASE!=="ready"))return;const id=window.setInterval(()=>setBuildNow(Date.now()),1000);return()=>window.clearInterval(id);},[]);useEffect(()=>{const active=phase!=="ready"&&LOAD_STARTED_MS>0;const elapsed=active?Math.max(0,buildNow-LOAD_STARTED_MS):0;const total=Math.max(0,LOAD_ETA_SEC)*1000;const raw=phase==="ready"?100:active&&total>0?Math.min(95,(elapsed/total)*100):0;const remain=Math.max(0,total-elapsed);setLoadPctHold((prev)=>Math.max(prev,raw));if(active)setLoadRemainHold((prev)=>Math.min(prev,remain));},[buildNow,phase]);const[barHidden,setBarHidden]=useState(false);/*@A*/
//~@@92@@
/*@@A*//*@B*/
//^@@93@@
/*@@B*//*@A*/
//~@@94@@
/*@@A*/const[handoff,setHandoff]=useState<""|"picks"|"approve"|"export">("");/*@B*/
//^@@95@@
/*@@B*/const[atEnd,setAtEnd]=useState(false);/*@A*/
//~@@96@@
/*@@A*/useEffect(()=>{if(!narrow||step==="review"){setBarHidden(false);return;} let lastY=window.scrollY;let stopTimer:ReturnType<typeof window.setTimeout>|undefined;const onScroll=()=>{const y=window.scrollY;if(y>lastY+2&&y>24)setBarHidden(true);else if(y<lastY-2)setBarHidden(false);lastY=y;if(stopTimer!==undefined)window.clearTimeout(stopTimer);stopTimer=window.setTimeout(()=>setBarHidden(false),450);};window.addEventListener("scroll",onScroll,{passive:true});return()=>{window.removeEventListener("scroll",onScroll);if(stopTimer!==undefined)window.clearTimeout(stopTimer);};},[narrow,step]);const storeKey=`xpc-picks-${PAGE_ID}-${handleOf(SIGNED_IN_HANDLE)||"owner"}`;const storeStamp=JSON.stringify([LOADED_RULES,LOADED_QA,LOADED_KEPT]);useEffect(()=>{try{if(PAGE_ID==="000000000000")return;const raw=memoGet(storeKey);if(raw==="")return;const saved=JSON.parse(raw)as{stamp:string;rules:Rules;qa:QAId|"";pins:string[]};if(saved.stamp!==storeStamp)return;setRules({...BASE,...saved.rules});setActiveQA(saved.qa);setPins(saved.pins);} catch(e){return;}},[]);useEffect(()=>{if(PAGE_ID!=="000000000000")memoSet(storeKey,JSON.stringify({stamp:storeStamp,rules,qa:activeQA,pins}));},[rules,activeQA,pins]);const archiveReady=phase==="ready";/*@A*/
//~@@97@@
/*@@A*/useEffect(()=>{setLikesLast((prev)=>({posts:rules.postsLikesMax>=0?rules.postsLikesMax:prev.posts,replies:rules.repliesLikesMax>=0?rules.repliesLikesMax:prev.replies,}));},[rules.postsLikesMax,rules.repliesLikesMax]);/*@A*/
//~@@98@@
/*@@A*//*@B*/
//^@@99@@
/*@@B*//*@A*/
//~@@100@@
/*@@A*//*@B*/
//^@@101@@
/*@@B*/const unpacking=phase!=="ready"&&LOAD_STARTED_MS>0;const counting=(phase==="ready"&&!LOADED_TOTALS&&pool.length===0)||unpacking;const postsPending=phase==="ready"&&!!LOADED_TOTALS&&LOADED_TOTALS.scanned>0&&pool.length===0;/*@B*/
//^@@102@@
/*@@B*//*@A*/
//~@@103@@
/*@@A*//*@B*/
//^@@104@@
/*@@B*/const staleWait=!!PAGE_STATUS&&PAGE_STATUS.tone==="info"&&(step==="signin"||/^(Sign in to X|Waiting for X sign-in|Signed in\b)/.test(PAGE_STATUS.lead));const setupItems:Array<{label:string;done:boolean}>=[{label:"Building your Pick screen…",done:PICK_BUILT},...(phase==="ready"?[{label:"Counting your posts…",done:!counting}]:[]),{label:"Adding Review and Run…",done:ALL_BUILT},...(phase==="ready"?[{label:"Loading your posts…",done:!postsPending&&!counting}]:[]),];/*@B*/
//^@@105@@
/*@@B*/const failedCount=LOADED_FAILED.length;/*@B*/
//^@@106@@
/*@@B*//*@A*/
//~@@107@@
/*@@A*//*@B*/
//^@@108@@
/*@@B*//*@A*/
//~@@109@@
/*@@A*//*@B*/
//^@@110@@
/*@@B*//*@A*/
//~@@111@@
/*@@A*/const scrollToId=(id:string)=>{const el=document.getElementById(id);if(el)el.scrollIntoView({behavior:"smooth",block:"start"});};/*@A*/
//~@@112@@
/*@@A*/const goStep=(id:Step)=>{if(id==="signin"||id==="archive")setStep(id);else if(id==="pick"&&PICK_BUILT&&archiveReady)setStep(id);else if(id==="review"&&ALL_BUILT&&archiveReady)setStep(id);else if(id==="run"&&runPhase!=="idle")setStep(id);};/*@A*/
//~@@113@@
/*@@A*//*@B*/
//^@@114@@
/*@@B*/const reviewOpen=archiveReady&&ALL_BUILT;const allLoaded=SIGNED_IN_HANDLE!==""&&ALL_BUILT&&archiveReady&&!setupItems.some((x)=>!x.done);const pageReady=ALL_BUILT;const primary=(():{label:string;action:()=>void;disabled?:boolean}|null=>{if(step==="signin")return pageReady?{label:"Next: Archive →",action:()=>goStep("archive")}:null;if(step==="archive"){if(!archiveReady||!PICK_BUILT)return null;return{label:"Next: Pick your rules →",action:()=>goStep("pick")};} if(step==="pick")return reviewOpen?{label:"Next: Review →",action:()=>goStep("review")}:null;if(step==="review")return null;if(failedCount>0)return{label:"Open failure tray",action:()=>scrollToId("run-tray")};return null;})();/*@B*/
//^@@115@@
/*@@B*/const heading=step==="run"&&runPhase==="done"?"Done":step==="signin"?"":STEP_META[step].heading;const hint=step==="run"&&runPhase==="done"?"Here is what was verified, plus optional cleanup on Google and Wayback.":step==="signin"?"":step==="archive"&&archiveReady?"Your archive is loaded.":step==="archive"&&unpacking?"Your archive is here. The bot is loading it now.":STEP_META[step].hint;/*@A*/
//~@@116@@
/*@@A*/const panel:CSSProperties={borderRadius:16,border:`1px solid ${theme.border.default}`,background:theme.bg.subtle,padding:24,};const subhead:CSSProperties={fontSize:17,fontWeight:650,margin:"0 0 4px",color:theme.text.primary};/*@A*/
//~@@117@@
/*@@A*/const tapLine=(sentence:string)=>(<div style={{fontSize:14,color:theme.text.secondary,lineHeight:1.5,marginTop:10}}>{sentence}</div>);const xDownloadLink=(<div style={{fontSize:13,color:theme.text.secondary,marginTop:10,lineHeight:1.45}}>Or request it yourself on <TextLink href="https://x.com/settings/download_your_data">X's Download your data page</TextLink> (opens in your own browser).</div>);const recentOnlyOffer=(<div style={_s10}><div style={_s8}>Optional, while you wait for the archive: start with your recent posts only (about the last 3,200). This is not your full history, and it still needs a preview and one Approve.</div><div>{tapLine("Start with recent posts only with the tap card in the chat.")}</div></div>);const dataGoesItems=[{label:"Sign-in",value:"To fetch your archive and later delete posts, you sign in to X once, yourself, in the bot's own browser. The bot never sees your password, and you can sign out of X anytime."},{label:"Your archive",value:"A copy is stored on the bot's computer so it can build your list and carry out the deletes you approve. Media files in the ZIP (the photos and videos themselves) are not imported. Posts that include photos or videos can still be in your cleanup list."},{label:"Sharing",value:"None of your data or information is sold, or shared with third parties or anyone else."},{label:"Deletes",value:"Deletes happen only after you approve your cleanup list."},{label:"After the run",value:"Taking posts off X does not take them off the rest of the internet. After the run, we offer to delete the archive copy from the bot's computer, and we can help with leftover copies on Google and the Wayback Machine."},];/*@A*/
//~@@118@@
/*@@A*//*@B*/
//^@@119@@
/*@@B*//*@A*/
//~@@120@@
/*@@A*/useEffect(()=>{setAtEnd(false);if(handoff==="")return;const el=document.getElementById("xpc-step-end");if(!el)return;if(typeof IntersectionObserver!=="undefined"){const io=new IntersectionObserver((entries)=>{if(entries.some((e)=>e.isIntersecting))setAtEnd(true);});io.observe(el);return()=>io.disconnect();} const check=()=>{if(el.getBoundingClientRect().top<=window.innerHeight)setAtEnd(true);};check();const opts:AddEventListenerOptions={passive:true,capture:true};window.addEventListener("scroll",check,opts);return()=>window.removeEventListener("scroll",check,opts);},[handoff,step]);/*@B*/
//^@@121@@
/*@@B*//*@A*/
//~@@122@@
/*@@A*//*@B*/
//^@@123@@
/*@@B*/const buildElapsed=BUILD_STARTED_MS>0?Math.max(0,buildNow-BUILD_STARTED_MS):0;const buildTotalMs=BUILD_ETA_MIN*60*1000;const buildPct=BUILD_DONE?100:Math.min(95,buildTotalMs>0?(buildElapsed/buildTotalMs)*100:0);const buildRemainMs=buildTotalMs-buildElapsed;const buildLeftMin=Math.max(0,Math.ceil(buildRemainMs/60000));const buildEtaPassed=!BUILD_DONE&&BUILD_STARTED_MS>0&&buildRemainMs<=0;const loadActive=!archiveReady&&LOAD_STARTED_MS>0;const loadElapsed=loadActive?Math.max(0,buildNow-LOAD_STARTED_MS):0;const loadTotalMs=Math.max(0,LOAD_ETA_SEC)*1000;const loadPctRaw=archiveReady?100:loadActive&&loadTotalMs>0?Math.min(95,(loadElapsed/loadTotalMs)*100):0;const loadRemainMs=loadActive?loadRemainHold:Math.max(0,loadTotalMs-loadElapsed);const loadPct=archiveReady?100:Math.max(loadPctHold,loadPctRaw);const loadEtaPassed=loadActive&&loadTotalMs>0&&loadRemainMs<=0;const loadLeftMin=Math.max(0,Math.ceil(loadRemainMs/60000));const loadLeftHours=Math.max(0,Math.ceil(loadRemainMs/3600000));const loadLeftLabel=loadEtaPassed?"Almost there":loadLeftMin>=90?`About ${loadLeftHours} hours left`:`About ${loadLeftMin} min left`;const lastCheckedText=lastCheckedLabel(LAST_CHECKED_MS);const privacyLine="Post content never leaves this computer. Nothing is deleted without your Approve.";const statusLine=SIGNED_IN_HANDLE===""?"Status: not signed in yet.":!archiveReady?loadActive?"Status: loading your archive.":phase==="waiting"||phase==="grabbing"?"Status: waiting for your archive from X.":"Status: signed in. The bot requests your archive on its own.":runPhase==="running"?"Status: running.":runPhase==="done"?"Status: done.":"Status: your archive is loaded.";const waitingLine=SIGNED_IN_HANDLE===""?"Waiting on you: sign in to X in the window in the chat.":!archiveReady?"Nothing is waiting on you.":runPhase==="running"?"Nothing is waiting on you. You can close this.":runPhase==="done"?"Waiting on you: you can review what was verified.":step==="review"||(reviewOpen&&step!=="pick"&&step!=="archive")?"Waiting on you: review the list and approve once.":PICK_BUILT?"Waiting on you: pick what goes, then review and approve.":"Nothing is waiting on you.";return(<Page title="X Post Cleaner" width="full" summary="Free. No card. Nothing to cancel. Sign in, get your archive, pick what goes, approve once." palette={["#6EC1FF","#4AA3E0","#B8DFFF"]}>{!BUILD_DONE&&(<div role="progressbar" aria-label="Setting up your page" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(buildPct)} style={{position:"fixed",inset:0,zIndex:9999,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:16,padding:24,boxSizing:"border-box",background:theme.bg.base,color:theme.text.primary,fontFamily:theme.font.family}}><div style={{fontSize:22,fontWeight:650,color:theme.text.primary}}>Setting up your page</div><div style={{width:"min(420px, 86%)",height:8,borderRadius:999,background:theme.fill.secondary,overflow:"hidden"}}><div style={{width:`${Math.max(0,Math.min(100,buildPct))}%`,height:"100%",background:theme.text.accent}}/></div><div style={{fontSize:15,color:theme.text.secondary}}>{buildEtaPassed?"Almost there":`About ${buildLeftMin} min left`}</div></div>)}{theme.kind==="light"&&<style>{`[data-canvas-page-title]{-webkit-text-stroke: 1.4px #0b1f33;paint-order: stroke fill;text-shadow: none}`}</style>}<style>{`.xpc-wrap{max-width: 1440px;margin: 0 auto;padding: 4px 12px 96px;box-sizing: border-box}.xpc-stepper{display: flex;align-items: center;gap: 6px;margin: 0 0 20px}.xpc-step{display: flex;align-items: center;gap: 8px;min-width: 0;background: none;border: 0;padding: 6px 4px;cursor: pointer;text-align: left;font: inherit;color: inherit}.xpc-step[disabled]{cursor: default;opacity: 0.45}.xpc-num{width: 26px;height: 26px;border-radius: 999px;display: inline-flex;align-items: center;justify-content: center;font-size: 13px;font-weight: 600;flex-shrink: 0}.xpc-step-label{font-size: 14px;font-weight: 600;white-space: nowrap}.xpc-shell{display: grid;grid-template-columns: 200px minmax(0, 1fr) 280px;gap: 32px;align-items: start}.xpc-rail, .xpc-summary{position: sticky;top: 24px}.xpc-rail{grid-column: 1}.xpc-shell > main{grid-column: 2}.xpc-summary{grid-column: 3}.xpc-shell:not(:has(> .xpc-summary)){grid-template-columns: minmax(0, 1fr)}.xpc-shell:not(:has(> .xpc-summary)) > main{grid-column: 1}h1{color: #8BE9FF !important;text-shadow: 0 0 6px rgba(110, 193, 255, 0.95), 0 0 18px rgba(74, 163, 224, 0.55), 0 0 36px rgba(110, 193, 255, 0.35)}@media (max-width: 1100px){.xpc-shell{grid-template-columns: minmax(0, 1fr)}.xpc-shell > main{grid-column: 1}.xpc-rail, .xpc-summary{display: none}}@media (max-width: 760px){.xpc-step-label{font-size: 12px}.xpc-wrap{padding: 0 0 112px}}@media (max-width: 520px){.xpc-step-label{display: none}.xpc-step[aria-current] .xpc-step-label{display: inline}}`}</style><div className={narrow&&primary&&step!=="review"?"xpc-wrap xpc-wrap-pickbar":"xpc-wrap"} style={{fontFamily:theme.font.family,color:theme.text.primary}}>{BUILD_DONE&&(<div id="xpc-top-status" role="status" style={{margin:"0 0 16px",padding:"12px 14px",borderRadius:12,border:`1px solid ${theme.border.default}`,background:theme.bg.subtle,display:"flex",flexDirection:"column",gap:4}}><div style={{fontSize:14,fontWeight:650,color:theme.text.primary}}>{statusLine}</div><div style={_s4}>{waitingLine}</div><div style={{fontSize:13,color:theme.text.tertiary,lineHeight:1.45}}>{privacyLine}</div></div>)}<div className="xpc-stepper" role="navigation" aria-label="Cleanup steps">{(["signin","archive","pick","review","run"]as Step[]).map((id,i)=>{const meta=STEP_META[id];const active=step===id;const locked=(id==="pick"&&!(PICK_BUILT&&archiveReady))||(id==="review"&&!(ALL_BUILT&&archiveReady))||((id==="run"||id==="review")/*@B*/
//^@@124@@
/*@@B*/);const label=id==="run"&&runPhase==="done"?"Done":meta.label;return(<div key={id} style={{display:"flex",alignItems:"center",gap:6,flex:i<4?1:"0 0 auto",minWidth:0}}><button type="button" className="xpc-step" disabled={locked||id==="pick"/*@A*/
//~@@125@@
/*@@A*/} onClick={()=>goStep(id)} aria-current={active?"step":undefined}><span className="xpc-num" style={{background:active?theme.fill.primary:theme.fill.secondary,color:active?theme.text.onPrimary:theme.text.secondary}}>{meta.n}</span><span className="xpc-step-label" style={{color:active?theme.text.primary:theme.text.secondary}}>{label}</span></button>{i<4&&<div style={{flex:1,height:1,background:theme.border.default,minWidth:12}}/>}</div>);})}</div><div className="xpc-shell">{null/*@A*/
//~@@126@@
/*@@Ac*/}<main style={_s13}>{setupItems.some((x)=>!x.done)&&(<div role="status" aria-live="polite" className="xpc-setup" style={{margin:"0 0 16px",padding:"12px 14px",borderRadius:10,border:`1px solid ${theme.border.default}`,background:theme.bg.subtle,fontSize:13.5,lineHeight:1.45,color:theme.text.secondary}}><div style={{fontWeight:650,color:theme.text.primary}}>Setting things up. This takes a few minutes the first time.</div><div>{PICK_BUILT?(archiveReady?"You can start picking rules now.":"You can look around while your archive loads."):"Pick opens in a moment."}</div><div style={{display:"flex",alignItems:"center",gap:10,marginTop:8}}><div style={{flex:1,height:4,borderRadius:2,background:theme.border.default,overflow:"hidden"}}><div style={{width:`${Math.round((100*setupItems.filter((x)=>x.done).length)/setupItems.length)}%`,height:"100%",background:theme.text.accent,transition:"width .4s"}}/></div><span className="xpc-setup-step" style={{fontSize:12.5,whiteSpace:"nowrap"}}>{(setupItems.find((x)=>!x.done)||setupItems[0]).label}</span></div></div>)}{unpacking&&step!=="signin"&&step!=="archive"&&(<div role="status" aria-live="polite" style={{margin:"0 0 16px",padding:"12px 14px",borderRadius:10,border:`1px solid ${theme.border.default}`,background:theme.fill.accentSubtle,fontSize:13.5,lineHeight:1.45,color:theme.text.secondary}}><div style={{fontWeight:650,color:theme.text.primary}}>Still loading your archive.</div><div>{loadLeftLabel}. Counts and previews fill in automatically when it is done.</div></div>)}{PAGE_STATUS&&!staleWait&&PAGE_STATUS.tone!=="ok"&&(PAGE_STATUS.lead!==""||PAGE_STATUS.text!=="")&&(<div role="status" style={{margin:"0 0 16px",padding:"10px 14px",borderRadius:10,border:`1px solid ${theme.border.default}`,background:theme.bg.subtle,fontSize:13.5,lineHeight:1.45,color:theme.text.secondary}}>{PAGE_STATUS.lead!==""&&<div style={{fontWeight:650,color:PAGE_STATUS.tone==="info"?theme.text.accent:theme.text.warning}}>{PAGE_STATUS.lead}</div>}{PAGE_STATUS.text}</div>)}<div style={{marginBottom:heading===""?0:22}}>{heading!==""&&<h2 style={{margin:0,fontSize:theme.font.heading2.fontSize,lineHeight:theme.font.heading2.lineHeight,fontFamily:theme.font.family,color:theme.text.primary,fontWeight:650}}>{heading}</h2>}{hint!==""&&<p style={{margin:"6px 0 0",fontSize:15,lineHeight:1.5,color:theme.text.secondary}}>{hint}</p>}{null/*@B*/
//^@@127@@
/*@@Bc*/}</div>{step==="signin"&&(<div style={{display:"flex",flexDirection:"column",gap:20}}>{SIGNED_IN_HANDLE!==""&&!(PAGE_STATUS&&PAGE_STATUS.tone!=="info"&&/sign in again/i.test(PAGE_STATUS.lead))?(<div style={{fontSize:15,fontWeight:650,color:theme.text.success,lineHeight:1.5}}>{`Signed in as @${SIGNED_IN_HANDLE.replace(/^@/,"")}`}</div>):(<div style={{fontSize:15,color:theme.text.primary,lineHeight:1.5}}>Sign in to X in the window in the chat. You sign in yourself; the bot never sees your password.</div>)}<div id="sig-about"><div style={subhead}>What this does</div><div style={{fontSize:14,color:theme.text.secondary,lineHeight:1.55}}>X Post Cleaner helps you delete old or unwanted X posts. You sign in once. The bot then requests your archive on its own (X can take hours or days). After the archive loads, you pick what goes, review the list, and approve once. It runs at X's pace. It is free. No card. Nothing to cancel.</div></div>{pageReady&&(<div className="xpc-next1" style={{display:"flex",flexDirection:"column",alignItems:"flex-start",gap:8}}>{allLoaded?(<div role="status" style={{fontSize:14,fontWeight:650,color:theme.text.success,lineHeight:1.45}}>Ready. Your Page and archive are loaded.</div>):(<div style={{fontSize:13.5,color:theme.text.secondary,lineHeight:1.45}}>Your page is ready. Next is your archive. After you sign in, the bot requests it on its own. X can take hours or days. Picking rules unlocks after your archive loads.</div>)}<Button label="Next: Archive →" variant="primary" onClick={()=>goStep("archive")}/></div>)}<div id="sig-data"><div style={subhead}>Where your data goes</div><Properties items={dataGoesItems.filter((x)=>x.label!=="Sign-in")}/></div></div>)}{step==="archive"&&(<div style={{display:"flex",flexDirection:"column",gap:20}}>{!archiveReady&&(<div id="arc-count-note" style={{fontSize:14,color:theme.text.secondary,lineHeight:1.55}}>The number on your X profile is a lifetime total and includes posts deleted over the years. Your archive only holds the posts that still exist, so your review count may be lower.</div>)}<div id="arc-get" style={{display:"flex",flexDirection:"column",gap:16}}>{phase==="choose"&&(<><div style={{...panel,background:theme.fill.accentSubtle,padding:"28px 28px"}}><Rows rows={[{title:"1. Request",detail:"The bot taps Download your data on X, in its own signed-in browser."},{title:"2. Wait",detail:"X emails a link. That can take hours or days. You can stay on this step and read what happens next. Picking rules unlocks after your archive loads."},{title:"3. Load",detail:"The bot downloads the file and loads it here. You never handle the ZIP."},]}/><div style={{marginTop:18}}>{xDownloadLink}</div></div>{tapLine("Tap Drop your archive in chat if you already have the file.")}{recentOnlyOffer}</>)}{(phase==="grabbing"||phase==="waiting"||loadActive)&&(<div id="arc-board" style={{...panel,padding:18,display:"flex",flexDirection:"column",gap:10}}><div style={_s3}>{loadActive?"Loading your archive":"Waiting for your archive"}</div><div style={{fontSize:14,color:theme.text.secondary,lineHeight:1.45}}>{loadActive?"Status: loading your archive.":"Status: waiting for your archive from X."}</div>{loadActive&&(<div role="progressbar" aria-label="Loading your archive" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(loadPct)}><div style={{height:8,borderRadius:999,background:theme.fill.secondary,overflow:"hidden"}}><div style={{width:`${Math.max(0,Math.min(100,loadPct))}%`,height:"100%",background:theme.text.accent}}/></div><div style={{fontSize:14,color:theme.text.secondary,marginTop:8}}>{loadLeftLabel}</div></div>)}{!loadActive&&<div style={_s4}>X can take hours or days. The bot will pull it in automatically.</div>}{lastCheckedText!==""&&<div style={_s12}>Last checked: {lastCheckedText}</div>}<div style={_s4}>Next: picking rules unlocks after your archive loads.</div></div>)}{phase==="manual"&&(<>{tapLine("Tap Drop your archive in chat. The bot reads the ZIP on its computer.")}<div><Button label="Let the bot fetch it instead" variant="quiet" onClick={()=>setPhase("choose")}/></div></>)}{phase==="ready"&&(<>{recentOnly?(<Callout tone="info" lead="Recent only · not your full history">Your recent posts (about the last 3,200 X can show). Older posts are not in this list. Your official archive is still the way to clean your full history.</Callout>):(<div role="status" style={{alignSelf:"flex-start",padding:"8px 14px",borderRadius:10,background:theme.fill.successSubtle,color:theme.text.success,fontSize:14,fontWeight:650}}>Archive loaded</div>)}{recentOnly&&(<div>{tapLine("Wait for the full archive with the tap card in the chat.")}</div>)}</>)}</div>{null/*@A*/
//~@@128@@
/*@@Ac*/}</div>)}{null/*@A*/
//~@@129@@
/*@@Ac*/}{null/*@B*/
//^@@130@@
/*@@Bc*/}{null/*@B*/
//^@@131@@
/*@@Bc*/}{null/*@A*/
//~@@132@@
/*@@Ac*/}<div id="xpc-step-end" aria-hidden="true" style={{height:1}}/></main>{null/*@B*/
//^@@133@@
/*@@Bc*/}</div></div>{null/*@B*/
//^@@134@@
/*@@Bc*/}</Page>);}