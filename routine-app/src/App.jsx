import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from "recharts";

// ── Constants ─────────────────────────────────────────────────────────────────

const DEFAULT_TASKS = [
  { id: "gym", label: "ジムでトレーニング", icon: "🏋️", category: "body" },
  { id: "whitening", label: "ホワイトニング", icon: "🦷", category: "health" },
  { id: "nikkei", label: "日経新聞読む", icon: "📰", category: "mind" },
  { id: "economy", label: "経済情報インプット", icon: "📊", category: "mind" },
  { id: "wake5", label: "５時起き", icon: "⏰", category: "discipline" },
  { id: "morning_protein", label: "朝プロテイン飲む", icon: "🥛", category: "body" },
  { id: "night_protein", label: "夜プロテイン飲む", icon: "🥛", category: "body" },
  { id: "zma", label: "夜ZMA飲む", icon: "💊", category: "health" },
  { id: "floss", label: "フロスする", icon: "🦷", category: "health" },
  { id: "cold_shower", label: "水シャワー", icon: "🚿", category: "discipline" },
  { id: "stretch_tfl", label: "大腿筋膜張筋伸ばし", icon: "🦵", category: "body" },
];

const CAT_COLORS = { body:"#00ff88", health:"#00cfff", mind:"#ff9f00", discipline:"#ff4466" };
const CAT_LABELS = { body:"ボディ", health:"ヘルス", mind:"マインド", discipline:"規律" };
const LV_THRESH  = [0,100,250,500,900,1500,2500,4000,6000,9000,13000];
const LV_TITLES  = ["ビギナー","ルーキー","レギュラー","アドバンス","エキスパート","マスター","グランドマスター","レジェンド","エリート","チャンピオン","神"];
const ICON_OPT   = ["🏋️","🦷","📰","📊","⏰","🥛","💊","📚","🧘","🏃","💧","🌅","🍎","😴","✏️","🎯","💪","🧠","❤️","🌿","☕","🚴","🎵","🧴","🍵"];
const DOW        = ["月","火","水","木","金","土","日"];

const BADGES = [
  { id:"first_check",  icon:"⭐", name:"ファーストステップ",    desc:"初めてチェックを達成",         color:"#ffcc00" },
  { id:"streak3",      icon:"🔥", name:"3日の炎",               desc:"任意タスクで3日連続達成",       color:"#ff9f00" },
  { id:"streak7",      icon:"🏅", name:"1週間の炎",             desc:"7日連続達成",                   color:"#ff7700" },
  { id:"streak30",     icon:"💥", name:"30日の炎",              desc:"30日連続達成",                  color:"#ff4400" },
  { id:"perfect_day",  icon:"💎", name:"完璧な1日",             desc:"全タスクを1日で達成",           color:"#00cfff" },
  { id:"perfect_week", icon:"👑", name:"パーフェクトウィーク",  desc:"7日連続で全タスク達成",         color:"#cc44ff" },
  { id:"xp500",        icon:"⚡", name:"XP500",                 desc:"累計500XP獲得",                 color:"#00ff88" },
  { id:"xp2000",       icon:"💫", name:"XP2000",               desc:"累計2000XP獲得",                color:"#00ff88" },
  { id:"checks50",     icon:"🏆", name:"50回達成",              desc:"累計50回チェック",              color:"#ffcc00" },
  { id:"checks200",    icon:"🌟", name:"200回達成",             desc:"累計200回チェック",             color:"#ff9f00" },
];

// ── Utilities ─────────────────────────────────────────────────────────────────

const toDate = (d) => d.toISOString().slice(0,10);
const todayStr = () => toDate(new Date());

function daysBetween(a, b) {
  if (!a) return null;
  return Math.floor((new Date(b) - new Date(a)) / 86400000);
}

function getLastN(n) {
  return Array.from({length:n}, (_,i) => {
    const d = new Date(); d.setDate(d.getDate() - (n-1-i)); return toDate(d);
  });
}

function getLvInfo(xp) {
  let lv = 0;
  for (let i = LV_THRESH.length-1; i >= 0; i--) { if (xp >= LV_THRESH[i]) { lv=i; break; } }
  if (lv >= LV_TITLES.length-1) return { lv, pct:100, cur:xp, need:xp };
  const base=LV_THRESH[lv], next=LV_THRESH[lv+1];
  return { lv, pct:Math.round(((xp-base)/(next-base))*100), cur:xp-base, need:next-base };
}

function hasPerfectWeek(hist, ids) {
  if (!ids.length) return false;
  const dates = Object.keys(hist).sort();
  let streak = 0;
  for (let i=0; i<dates.length; i++) {
    const ok = ids.every(id => (hist[dates[i]]||[]).includes(id));
    if (ok) {
      if (i>0) { const p=new Date(dates[i-1]); p.setDate(p.getDate()+1); streak = toDate(p)===dates[i] ? streak+1 : 1; }
      else streak=1;
      if (streak>=7) return true;
    } else { streak=0; }
  }
  return false;
}

function evalBadges(gs, hist, tasks, earned) {
  const ids = tasks.map(t=>t.id);
  const total = ids.reduce((s,id)=>s+(gs.tasks[id]?.totalDone||0),0);
  const best  = Math.max(0,...ids.map(id=>Math.max(gs.tasks[id]?.longestStreak||0, gs.tasks[id]?.streak||0)));
  const perfD = Object.values(hist).filter(c=>ids.length&&ids.every(id=>c.includes(id))).length;
  const cond  = {
    first_check:total>=1, streak3:best>=3, streak7:best>=7, streak30:best>=30,
    perfect_day:perfD>=1, perfect_week:hasPerfectWeek(hist,ids),
    xp500:gs.xp>=500, xp2000:gs.xp>=2000, checks50:total>=50, checks200:total>=200,
  };
  return BADGES.filter(b=>cond[b.id]&&!earned.includes(b.id)).map(b=>b.id);
}

function heatCol(pct) {
  if (pct===null) return "rgba(255,255,255,0.04)";
  if (pct===0)    return "rgba(255,255,255,0.07)";
  if (pct<40)     return "rgba(255,90,70,0.22)";
  if (pct<75)     return "rgba(255,180,0,0.35)";
  if (pct<100)    return "rgba(80,220,140,0.45)";
  return "rgba(0,255,136,0.82)";
}

// ── Styles ────────────────────────────────────────────────────────────────────

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Rajdhani:wght@600;700&family=Share+Tech+Mono&display=swap');
*{box-sizing:border-box;margin:0;padding:0}body{background:#060810}
.rf{font-family:'Rajdhani',sans-serif;font-weight:700}
.mf{font-family:'Share Tech Mono',monospace}
.task-row{background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.07);border-radius:12px;padding:12px 14px;display:flex;align-items:center;gap:12px;cursor:pointer;transition:all .18s ease;border-left:3px solid transparent}
.task-row:hover:not(.done){background:rgba(255,255,255,.06);border-color:rgba(255,255,255,.13);transform:translateX(2px)}
.task-row.done{background:rgba(0,255,136,.04);border-color:rgba(0,255,136,.18);cursor:default}
.task-row.fl{animation:chk .55s ease}
@keyframes chk{0%{transform:scale(1)}35%{transform:scale(1.022);box-shadow:0 0 26px rgba(0,255,136,.4)}100%{transform:scale(1)}}
.circ{width:26px;height:26px;border-radius:50%;border:2px solid rgba(255,255,255,.2);background:transparent;display:flex;align-items:center;justify-content:center;flex-shrink:0;transition:all .22s;font-size:13px}
.circ.done{background:#00ff88;border-color:#00ff88;box-shadow:0 0 10px rgba(0,255,136,.5);color:#060810}
.xpbar{height:5px;border-radius:3px;background:rgba(255,255,255,.08);overflow:hidden}
.xpfil{height:100%;border-radius:3px;background:linear-gradient(90deg,#00ff88,#00cfff);transition:width .8s cubic-bezier(.34,1.56,.64,1);box-shadow:0 0 7px rgba(0,255,136,.5)}
.dbar{height:7px;border-radius:4px;background:rgba(255,255,255,.08);overflow:hidden}
.dfil{height:100%;border-radius:4px;transition:width .5s ease}
.sl{font-family:'Share Tech Mono',monospace;font-size:10px;letter-spacing:1px;text-transform:uppercase;color:rgba(255,255,255,.28);margin-bottom:8px}
.card{background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.07);border-radius:12px;padding:14px 16px}
.badge-card{border-radius:12px;padding:14px;text-align:center;transition:all .2s}
.badge-card.on{background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12)}
.badge-card.off{background:rgba(255,255,255,.02);border:1px solid rgba(255,255,255,.04);opacity:.42;filter:grayscale(1)}
.hcell{border-radius:5px;aspect-ratio:1;display:flex;align-items:center;justify-content:center;position:relative;min-height:32px}
.hcell:hover .htip{display:block}
.htip{display:none;position:absolute;bottom:calc(100% + 5px);left:50%;transform:translateX(-50%);background:#1a1f30;border:1px solid rgba(255,255,255,.15);border-radius:7px;padding:5px 9px;font-size:10px;white-space:nowrap;z-index:99;pointer-events:none;font-family:'Share Tech Mono',monospace;color:#e0e8ff}
.nav{flex:1;display:flex;flex-direction:column;align-items:center;gap:2px;padding:10px 4px;background:transparent;border:none;cursor:pointer;transition:color .2s;color:rgba(255,255,255,.32);font-size:10px;font-family:'Share Tech Mono',monospace;position:relative}
.nav.on{color:#00ff88}
.tab-sw{padding:6px 14px;border-radius:20px;border:1px solid rgba(255,255,255,.12);background:transparent;color:rgba(255,255,255,.4);cursor:pointer;font-family:'Share Tech Mono',monospace;font-size:11px;transition:all .2s}
.tab-sw.on{background:rgba(0,255,136,.12);border-color:rgba(0,255,136,.4);color:#00ff88}
.ico{font-size:18px;border-radius:8px;padding:6px;cursor:pointer;background:transparent;border:2px solid transparent;transition:all .15s}
.ico:hover,.ico.sel{background:rgba(0,255,136,.12);border-color:rgba(0,255,136,.4)}
.inp{background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.12);border-radius:8px;padding:9px 12px;color:#e0e8ff;font-family:'Share Tech Mono',monospace;font-size:13px;outline:none;width:100%}
.inp:focus{border-color:rgba(0,255,136,.4)}
.catb{padding:6px 12px;border-radius:20px;border:1px solid rgba(255,255,255,.1);background:transparent;font-family:'Share Tech Mono',monospace;font-size:11px;cursor:pointer;transition:all .2s;color:rgba(255,255,255,.4)}
.addbt{background:rgba(0,255,136,.14);border:1px solid rgba(0,255,136,.38);color:#00ff88;border-radius:8px;padding:9px 18px;font-family:'Share Tech Mono',monospace;font-size:13px;cursor:pointer;transition:all .2s;width:100%}
.addbt:hover{background:rgba(0,255,136,.24)}
.addbt:disabled{opacity:.4;cursor:default}
.updn{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);border-radius:6px;padding:4px 8px;color:rgba(255,255,255,.4);cursor:pointer;font-size:12px;transition:all .15s}
.updn:hover{background:rgba(255,255,255,.1);color:#fff}
.del{background:rgba(255,68,102,.08);border:1px solid rgba(255,68,102,.2);border-radius:6px;padding:4px 8px;color:#ff6688;cursor:pointer;font-size:12px;transition:all .15s}
.del:hover{background:rgba(255,68,102,.18)}
.popup{position:fixed;top:20px;left:50%;transform:translateX(-50%);background:rgba(8,11,24,.96);border:1px solid rgba(0,255,136,.5);border-radius:14px;padding:14px 26px;z-index:999;text-align:center;backdrop-filter:blur(14px);animation:pop .4s cubic-bezier(.34,1.56,.64,1)}
@keyframes pop{0%{opacity:0;transform:translateX(-50%) translateY(-10px) scale(.88)}100%{opacity:1;transform:translateX(-50%) translateY(0) scale(1)}}
.scan{position:fixed;top:0;left:0;right:0;bottom:0;background:repeating-linear-gradient(0deg,transparent,transparent 2px,rgba(0,0,0,.025) 2px,rgba(0,0,0,.025) 4px);pointer-events:none;z-index:0}
`;

// ── App ───────────────────────────────────────────────────────────────────────

export default function App() {
  const [tab,     setTab]     = useState("home");
  const [tasks,   setTasks]   = useState(null);
  const [gs,      setGs]      = useState(null);
  const [hist,    setHist]    = useState({});
  const [xpHist,  setXpHist]  = useState({});
  const [badges,  setBadges]  = useState([]);
  const [loaded,  setLoaded]  = useState(false);
  const [flash,   setFlash]   = useState({});
  const [popup,   setPopup]   = useState(null);
  const [editMode,setEditMode]= useState(false);
  const [addLbl,  setAddLbl]  = useState("");
  const [addIco,  setAddIco]  = useState("🎯");
  const [addCat,  setAddCat]  = useState("body");
  const [rPer,    setRPer]    = useState("week");
  const [td,      setTd]      = useState(todayStr());
  const [dragIdx, setDragIdx] = useState(null);
  const [dragOverIdx, setDragOverIdx] = useState(null);
  const touchDragRef = useRef({active:false, startY:0, currentY:0, itemHeight:0, startIdx:null});

  // Load
  useEffect(() => {
    (async () => {
      // Always set defaults first so tasks is never null
      setGs({xp:0,tasks:{}}); setTasks(DEFAULT_TASKS); setHist({}); setBadges([]); setXpHist({});
      try {
        if (typeof window.storage === "undefined") { setLoaded(true); return; }
        const [sr,tr,hr,br,xr] = await Promise.all([
          window.storage.get("rs2-state" ).catch(()=>null),
          window.storage.get("rs2-tasks" ).catch(()=>null),
          window.storage.get("rs2-hist"  ).catch(()=>null),
          window.storage.get("rs2-badges").catch(()=>null),
          window.storage.get("rs2-xphist").catch(()=>null),
        ]);
        if (sr) setGs(JSON.parse(sr.value));
        if (tr) setTasks(JSON.parse(tr.value));
        if (hr) setHist(JSON.parse(hr.value));
        if (br) setBadges(JSON.parse(br.value));
        if (xr) setXpHist(JSON.parse(xr.value));
      } catch(e) { console.warn("Storage load error:", e); }
      setLoaded(true);
    })();
  }, []);

  // Midnight reset — recalculate td when day changes
  useEffect(() => {
    const calcMs = () => {
      const now = new Date();
      const next = new Date(now); next.setHours(24,0,0,0);
      return next - now;
    };
    let timer = setTimeout(function tick() {
      setTd(todayStr());
      timer = setTimeout(tick, calcMs());
    }, calcMs());
    return () => clearTimeout(timer);
  }, []);

  const save = useCallback((ngs,nt,nh,nb,nxh) => {
    if (typeof window.storage === "undefined") return;
    Promise.all([
      window.storage.set("rs2-state",  JSON.stringify(ngs)),
      window.storage.set("rs2-tasks",  JSON.stringify(nt)),
      window.storage.set("rs2-hist",   JSON.stringify(nh)),
      window.storage.set("rs2-badges", JSON.stringify(nb)),
      window.storage.set("rs2-xphist", JSON.stringify(nxh||{})),
    ]).catch(console.error);
  }, []);

  // Check task (toggle)
  const handleCheck = useCallback((taskId) => {
    if (!gs||!tasks) return;
    const todayList = hist[td]||[];
    const alreadyChecked = todayList.includes(taskId);

    if (alreadyChecked) {
      // ── Uncheck ──
      const xpGained = (xpHist[td]||{})[taskId] || 10;
      const t_ = gs.tasks[taskId]||{};
      // find previous check date before today
      const prevDate = Object.keys(hist).filter(d=>d<td&&(hist[d]||[]).includes(taskId)).sort().pop()||null;
      const prevStreak = prevDate ? (()=>{
        // recount streak up to prevDate
        let s=0, cur=prevDate;
        while(true){
          if(!(hist[cur]||[]).includes(taskId)) break;
          s++;
          const p=new Date(cur); p.setDate(p.getDate()-1);
          cur=toDate(p);
        }
        return s;
      })() : 0;

      const ngs = {...gs, xp: Math.max(0, gs.xp - xpGained), tasks:{...gs.tasks,[taskId]:{
        ...t_,
        streak: prevStreak,
        lastChecked: prevDate,
        totalDone: Math.max(0,(t_.totalDone||1)-1),
      }}};
      const nh  = {...hist, [td]: todayList.filter(id=>id!==taskId)};
      const nxh = {...xpHist, [td]: {...(xpHist[td]||{}), [taskId]: undefined}};
      setGs(ngs); setHist(nh); setXpHist(nxh);
      save(ngs, tasks, nh, badges, nxh);
      return;
    }

    // ── Check ──
    setFlash(p=>({...p,[taskId]:true}));
    setTimeout(()=>setFlash(p=>({...p,[taskId]:false})),700);

    const t_ = gs.tasks[taskId]||{streak:0,lastChecked:null,longestStreak:0,totalDone:0};
    const ds  = daysBetween(t_.lastChecked,td);
    const nStreak = ds===0 ? t_.streak : ds===1 ? t_.streak+1 : 1;
    const xpG = 10+Math.min(nStreak*2,40);

    const ngs = {...gs, xp:gs.xp+xpG, tasks:{...gs.tasks,[taskId]:{streak:nStreak,lastChecked:td,longestStreak:Math.max(t_.longestStreak||0,nStreak),totalDone:(t_.totalDone||0)+1}}};
    const nh  = {...hist,[td]:[...todayList,taskId]};
    const nxh = {...xpHist,[td]:{...(xpHist[td]||{}),[taskId]:xpG}};
    const nbi = evalBadges(ngs,nh,tasks,badges);
    const nb  = [...badges,...nbi];
    setGs(ngs); setHist(nh); setXpHist(nxh); setBadges(nb);
    save(ngs,tasks,nh,nb,nxh);
    if (nbi.length) { setPopup(BADGES.find(b=>b.id===nbi[0])); setTimeout(()=>setPopup(null),3500); }
  },[gs,tasks,hist,xpHist,badges,td,save]);

  // Check all unchecked tasks at once
  const handleCheckAll = useCallback(()=>{
    if (!gs||!tasks) return;
    const todayList = hist[td]||[];
    const unchecked = tasks.filter(t=>!todayList.includes(t.id));
    if (!unchecked.length) return;

    let ngs = {...gs, tasks:{...gs.tasks}};
    let newList = [...todayList];
    let nxh = {...xpHist, [td]:{...(xpHist[td]||{})}};
    const newFlash = {};

    for (const task of unchecked) {
      const t_ = ngs.tasks[task.id]||{streak:0,lastChecked:null,longestStreak:0,totalDone:0};
      const ds  = daysBetween(t_.lastChecked,td);
      const nStreak = ds===0 ? t_.streak : ds===1 ? t_.streak+1 : 1;
      const xpG = 10+Math.min(nStreak*2,40);
      ngs = {...ngs, xp:ngs.xp+xpG, tasks:{...ngs.tasks,[task.id]:{streak:nStreak,lastChecked:td,longestStreak:Math.max(t_.longestStreak||0,nStreak),totalDone:(t_.totalDone||0)+1}}};
      newList.push(task.id);
      nxh[td][task.id] = xpG;
      newFlash[task.id]=true;
    }

    const nh  = {...hist,[td]:newList};
    const nbi = evalBadges(ngs,nh,tasks,badges);
    const nb  = [...badges,...nbi];
    setFlash(newFlash);
    setTimeout(()=>setFlash({}),700);
    setGs(ngs); setHist(nh); setXpHist(nxh); setBadges(nb);
    save(ngs,tasks,nh,nb,nxh);
    if (nbi.length) { setPopup(BADGES.find(b=>b.id===nbi[0])); setTimeout(()=>setPopup(null),3500); }
  },[gs,tasks,hist,xpHist,badges,td,save]);

  // Task management
  const handleAdd = useCallback(()=>{
    if (!addLbl.trim()) return;
    const nt=[...tasks,{id:"c_"+Date.now(),label:addLbl.trim(),icon:addIco,category:addCat}];
    setTasks(nt); setAddLbl(""); save(gs,nt,hist,badges,xpHist);
  },[addLbl,addIco,addCat,tasks,gs,hist,badges,xpHist,save]);

  const handleDel = useCallback((id)=>{
    const nt=tasks.filter(t=>t.id!==id); setTasks(nt); save(gs,nt,hist,badges,xpHist);
  },[tasks,gs,hist,badges,xpHist,save]);

  const handleMove = useCallback((id,dir)=>{
    const i=tasks.findIndex(t=>t.id===id);
    if ((dir<0&&i===0)||(dir>0&&i===tasks.length-1)) return;
    const nt=[...tasks]; [nt[i],nt[i+dir]]=[nt[i+dir],nt[i]];
    setTasks(nt); save(gs,nt,hist,badges,xpHist);
  },[tasks,gs,hist,badges,xpHist,save]);

  const reorderTasks = useCallback((fromIdx, toIdx) => {
    if (fromIdx === toIdx || toIdx < 0 || toIdx >= tasks.length) return;
    const nt = [...tasks];
    nt.splice(toIdx, 0, nt.splice(fromIdx, 1)[0]);
    setTasks(nt);
    save(gs, nt, hist, badges, xpHist);
  }, [tasks, gs, hist, badges, xpHist, save]);

  const handleTouchStart = useCallback((e, idx) => {
    if (!editMode) return;
    const ref = touchDragRef.current;
    ref.active = true;
    ref.startY = e.touches[0].clientY;
    ref.currentY = e.touches[0].clientY;
    ref.startIdx = idx;
    ref.itemHeight = e.currentTarget.getBoundingClientRect().height + 6;
    setDragIdx(idx);
    setDragOverIdx(idx);
  }, [editMode]);

  const handleTouchMove = useCallback((e) => {
    if (!touchDragRef.current.active || !tasks) return;
    e.preventDefault();
    const ref = touchDragRef.current;
    ref.currentY = e.touches[0].clientY;
    const delta = ref.currentY - ref.startY;
    const offset = Math.round(delta / ref.itemHeight);
    const newIdx = Math.max(0, Math.min(tasks.length - 1, ref.startIdx + offset));
    setDragOverIdx(newIdx);
  }, [tasks]);

  const handleTouchEnd = useCallback(() => {
    const ref = touchDragRef.current;
    if (!ref.active) return;
    ref.active = false;
    reorderTasks(ref.startIdx, dragOverIdx);
    setDragIdx(null);
    setDragOverIdx(null);
  }, [dragOverIdx, reorderTasks]);

  // Derived
  const todayList   = useMemo(()=>hist[td]||[],[hist,td]);
  const doneToday   = tasks ? tasks.filter(t=>todayList.includes(t.id)).length : 0;
  const compPct     = tasks?.length ? Math.round((doneToday/tasks.length)*100) : 0;
  const lvInfo      = gs ? getLvInfo(gs.xp) : {lv:0,pct:0,cur:0,need:100};

  const reportData = useMemo(()=>{
    if (!tasks) return [];
    const ids=tasks.map(t=>t.id), days=getLastN(rPer==="week"?7:30);
    return days.map(d=>{
      const c=hist[d]||[], done=ids.filter(id=>c.includes(id)).length;
      return {label:d.slice(5).replace("-","/"),date:d,pct:ids.length?Math.round((done/ids.length)*100):0,done};
    });
  },[hist,tasks,rPer]);

  const avgPct   = useMemo(()=>reportData.length?Math.round(reportData.reduce((s,d)=>s+d.pct,0)/reportData.length):0,[reportData]);
  const bestTask = useMemo(()=>tasks&&gs?[...tasks].sort((a,b)=>(gs.tasks[b.id]?.totalDone||0)-(gs.tasks[a.id]?.totalDone||0))[0]:null,[tasks,gs]);
  const maxDone  = useMemo(()=>tasks&&gs?Math.max(...tasks.map(t=>gs.tasks[t.id]?.totalDone||0),1):1,[tasks,gs]);

  const heatData = useMemo(()=>{
    if (!tasks) return [];
    const ids=tasks.map(t=>t.id), days35=getLastN(35);
    const fdow=new Date(days35[0]).getDay(), pad=fdow===0?6:fdow-1;
    const cells=Array(pad).fill(null);
    for (const d of days35) {
      const c=hist[d]||[], done=ids.filter(id=>c.includes(id)).length;
      cells.push({date:d,pct:ids.length?Math.round((done/ids.length)*100):0,done,total:ids.length,isToday:d===td});
    }
    return cells;
  },[hist,tasks,td]);

  if (!loaded||!gs||!tasks) return (
    <div style={{background:"#060810",minHeight:"100vh",display:"flex",alignItems:"center",justifyContent:"center"}}>
      <div style={{color:"#00ff88",fontFamily:"monospace",fontSize:18}}>Loading…</div>
    </div>
  );

  const W = {maxWidth:520,margin:"0 auto",padding:"0 16px"};

  return (
    <div style={{background:"#060810",minHeight:"100vh",color:"#e0e8ff",paddingBottom:80}}>
      <style>{CSS}</style>
      <div className="scan"/>

      {/* Badge popup */}
      {popup&&(
        <div className="popup">
          <div style={{fontSize:34,marginBottom:6}}>{popup.icon}</div>
          <div className="rf" style={{fontSize:15,color:popup.color,letterSpacing:1}}>バッジ獲得！</div>
          <div style={{fontSize:13,marginTop:3,color:"rgba(255,255,255,.7)"}}>{popup.name}</div>
          <div style={{fontSize:11,marginTop:2,color:"rgba(255,255,255,.35)"}}>{popup.desc}</div>
        </div>
      )}

      {/* Header */}
      <div style={{background:"linear-gradient(180deg,rgba(0,255,136,.07) 0%,transparent 100%)",borderBottom:"1px solid rgba(0,255,136,.1)",padding:"20px 0 16px",position:"relative",zIndex:1}}>
        <div style={W}>
          <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:14}}>
            <div>
              <div className="mf" style={{fontSize:10,letterSpacing:3,color:"rgba(0,255,136,.6)",marginBottom:3}}>DAILY ROUTINE</div>
              <div className="rf" style={{fontSize:22,lineHeight:1}}>{td}</div>
            </div>
            <div style={{textAlign:"right"}}>
              <div className="mf" style={{fontSize:10,color:"rgba(255,255,255,.35)",marginBottom:2}}>Lv.{lvInfo.lv} {LV_TITLES[lvInfo.lv]}</div>
              <div className="rf" style={{fontSize:26,color:"#00ff88",textShadow:"0 0 18px rgba(0,255,136,.5)"}}>{gs.xp.toLocaleString()} XP</div>
            </div>
          </div>
          <div className="xpbar" style={{marginBottom:4}}>
            <div className="xpfil" style={{width:`${lvInfo.pct}%`}}/>
          </div>
          <div style={{display:"flex",justifyContent:"space-between",fontSize:10,color:"rgba(255,255,255,.27)",marginBottom:14}}>
            <span>Lv.{lvInfo.lv}</span><span>{lvInfo.cur}/{lvInfo.need} → Lv.{lvInfo.lv+1}</span>
          </div>
          <div className="card" style={{padding:"10px 14px"}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}>
              <span className="mf" style={{fontSize:11,color:"rgba(255,255,255,.4)"}}>TODAY</span>
              <span className="rf" style={{fontSize:20,color:compPct===100?"#00ff88":"#fff"}}>
                {doneToday}/{tasks.length}{compPct===100?" 🎉":""}
              </span>
            </div>
            <div className="dbar">
              <div className="dfil" style={{width:`${compPct}%`,background:compPct===100?"linear-gradient(90deg,#00ff88,#00cfff)":compPct>60?"linear-gradient(90deg,#ff9f00,#ffcc00)":"linear-gradient(90deg,#ff4466,#ff7700)",boxShadow:compPct===100?"0 0 10px rgba(0,255,136,.6)":"none"}}/>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div style={{...W,marginTop:18,position:"relative",zIndex:1}}>

        {/* ── HOME ── */}
        {tab==="home"&&(
          <div>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
              <div className="sl" style={{marginBottom:0}}>CHECKLIST</div>
              {compPct<100 && (
                <button onClick={handleCheckAll}
                  style={{background:"rgba(0,255,136,.12)",border:"1px solid rgba(0,255,136,.35)",borderRadius:20,padding:"4px 14px",color:"#00ff88",fontFamily:"'Share Tech Mono',monospace",fontSize:11,cursor:"pointer",transition:"all .2s",display:"flex",alignItems:"center",gap:5}}
                  onMouseEnter={e=>{e.target.style.background="rgba(0,255,136,.24)"}}
                  onMouseLeave={e=>{e.target.style.background="rgba(0,255,136,.12)"}}>
                  ✓ 一括チェック
                </button>
              )}
              {compPct===100 && (
                <span className="mf" style={{fontSize:11,color:"rgba(0,255,136,.6)"}}>✓ 全部完了！</span>
              )}
            </div>
            <div style={{display:"flex",flexDirection:"column",gap:7}}>
              {tasks.map(task=>{
                const t_=gs.tasks[task.id]||{};
                const checked=todayList.includes(task.id);
                const ds=daysBetween(t_.lastChecked,td);
                const stale=!checked&&ds!==null&&ds>=2;
                const cc=CAT_COLORS[task.category];
                return (
                  <div key={task.id} className={`task-row${checked?" done":""}${flash[task.id]?" fl":""}`}
                    onClick={()=>handleCheck(task.id)} style={{borderLeftColor:checked?cc:"transparent",cursor:"pointer"}}>
                    <div className={`circ${checked?" done":""}`}>{checked?"✓":""}</div>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{display:"flex",alignItems:"center",gap:7,marginBottom:3}}>
                        <span style={{fontSize:15}}>{task.icon}</span>
                        <span className="rf" style={{fontSize:14,color:checked?"rgba(255,255,255,.4)":"#fff",textDecoration:checked?"line-through":"none"}}>{task.label}</span>
                      </div>
                      <div style={{display:"flex",gap:5,flexWrap:"wrap"}}>
                        {(t_.streak||0)>0&&<span className="mf" style={{fontSize:10,padding:"1px 7px",borderRadius:20,background:`${cc}18`,border:`1px solid ${cc}44`,color:cc}}>🔥 {t_.streak}日連続</span>}
                        {stale&&<span className="mf" style={{fontSize:10,padding:"1px 7px",borderRadius:20,background:"rgba(255,68,102,.12)",border:"1px solid rgba(255,68,102,.3)",color:"#ff6688"}}>⚠ {ds}日間未実施</span>}
                        {!t_.lastChecked&&<span className="mf" style={{fontSize:10,color:"rgba(255,255,255,.2)"}}>まだ未実施</span>}
                        {checked&&<span className="mf" style={{fontSize:10,color:"rgba(255,255,255,.18)"}}>タップで取り消し</span>}
                      </div>
                    </div>
                    <div style={{textAlign:"right"}}>
                      <div className="mf" style={{fontSize:9,color:"rgba(255,255,255,.22)"}}>TOTAL</div>
                      <div className="rf" style={{fontSize:20,color:cc,lineHeight:1}}>{t_.totalDone||0}</div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mf" style={{textAlign:"center",fontSize:10,color:"rgba(255,255,255,.15)",marginTop:16}}>
              チェックで10〜50 XP獲得 • 連続でボーナスUP
            </div>
          </div>
        )}

        {/* ── CALENDAR ── */}
        {tab==="calendar"&&(
          <div>
            <div className="sl">HEATMAP — 過去35日</div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:3,marginBottom:3}}>
              {DOW.map(d=><div key={d} className="mf" style={{textAlign:"center",fontSize:9,color:"rgba(255,255,255,.28)"}}>{d}</div>)}
            </div>
            <div style={{display:"grid",gridTemplateColumns:"repeat(7,1fr)",gap:3,marginBottom:18}}>
              {heatData.map((cell,i)=>(
                <div key={i} className="hcell"
                  style={{background:cell?heatCol(cell.pct):"transparent",outline:cell?.isToday?"2px solid rgba(0,255,136,.55)":"none",borderRadius:5}}>
                  {cell&&<div className="htip">{cell.date}<br/>{cell.done}/{cell.total} ({cell.pct}%)</div>}
                </div>
              ))}
            </div>
            {/* Legend */}
            <div style={{display:"flex",alignItems:"center",gap:5,justifyContent:"center",marginBottom:22}}>
              <span className="mf" style={{fontSize:10,color:"rgba(255,255,255,.3)"}}>0%</span>
              {[0,25,50,80,100].map(p=><div key={p} style={{width:15,height:15,borderRadius:3,background:heatCol(p)}}/>)}
              <span className="mf" style={{fontSize:10,color:"rgba(255,255,255,.3)"}}>100%</span>
            </div>
            {/* Per task detail */}
            <div className="sl">タスク別 — 直近7日 & ストリーク</div>
            <div style={{display:"flex",flexDirection:"column",gap:6}}>
              {tasks.map(task=>{
                const t_=gs.tasks[task.id]||{};
                const cc=CAT_COLORS[task.category];
                const ds=daysBetween(t_.lastChecked,td);
                const stale=!todayList.includes(task.id)&&ds!==null&&ds>=2;
                const w7=getLastN(7);
                return (
                  <div key={task.id} className="card" style={{padding:"10px 14px",display:"flex",alignItems:"center",gap:10}}>
                    <span style={{fontSize:16}}>{task.icon}</span>
                    <div style={{flex:1}}>
                      <div className="rf" style={{fontSize:13,marginBottom:4}}>{task.label}</div>
                      <div style={{display:"flex",gap:8}}>
                        <span className="mf" style={{fontSize:10,color:"rgba(255,255,255,.35)"}}>現在 <span style={{color:cc}}>{t_.streak||0}日</span></span>
                        <span className="mf" style={{fontSize:10,color:"rgba(255,255,255,.35)"}}>最長 <span style={{color:"#ffcc00"}}>{t_.longestStreak||0}日</span></span>
                        {stale&&<span className="mf" style={{fontSize:10,color:"#ff6688"}}>⚠ {ds}日未実施</span>}
                      </div>
                    </div>
                    <div style={{display:"flex",gap:3}}>
                      {w7.map(d=>{
                        const done=(hist[d]||[]).includes(task.id);
                        const isT=d===td;
                        return <div key={d} style={{width:11,height:11,borderRadius:3,background:done?cc:"rgba(255,255,255,.08)",outline:isT?"1px solid rgba(255,255,255,.3)":"none"}}/>;
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── REPORT ── */}
        {tab==="report"&&(
          <div>
            <div style={{display:"flex",gap:8,marginBottom:18}}>
              {[["week","週間"],["month","月間"]].map(([v,l])=>(
                <button key={v} className={`tab-sw${rPer===v?" on":""}`} onClick={()=>setRPer(v)}>{l}</button>
              ))}
            </div>
            {/* Summary */}
            <div style={{display:"flex",gap:8,marginBottom:20}}>
              <div className="card" style={{flex:1,textAlign:"center"}}>
                <div className="mf" style={{fontSize:10,color:"rgba(255,255,255,.3)",marginBottom:4}}>平均達成率</div>
                <div className="rf" style={{fontSize:28,color:avgPct>=80?"#00ff88":avgPct>=50?"#ff9f00":"#ff4466"}}>{avgPct}%</div>
              </div>
              <div className="card" style={{flex:1,textAlign:"center"}}>
                <div className="mf" style={{fontSize:10,color:"rgba(255,255,255,.3)",marginBottom:4}}>継続No.1</div>
                <div style={{fontSize:22}}>{bestTask?.icon}</div>
                <div className="rf" style={{fontSize:11,color:"rgba(255,255,255,.6)",lineHeight:1.3,marginTop:2}}>{bestTask?.label}</div>
              </div>
              <div className="card" style={{flex:1,textAlign:"center"}}>
                <div className="mf" style={{fontSize:10,color:"rgba(255,255,255,.3)",marginBottom:4}}>合計XP</div>
                <div className="rf" style={{fontSize:22,color:"#00cfff"}}>{gs.xp.toLocaleString()}</div>
              </div>
            </div>
            {/* Bar chart */}
            <div className="sl">達成率(%)</div>
            <div className="card" style={{padding:"16px 6px"}}>
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={reportData} margin={{top:0,right:4,left:-22,bottom:0}}>
                  <XAxis dataKey="label" tick={{fill:"rgba(255,255,255,.3)",fontSize:9,fontFamily:"Share Tech Mono"}} tickLine={false} axisLine={false}/>
                  <YAxis domain={[0,100]} tick={{fill:"rgba(255,255,255,.3)",fontSize:9}} tickLine={false} axisLine={false}/>
                  <Tooltip contentStyle={{background:"#1a1f30",border:"1px solid rgba(255,255,255,.15)",borderRadius:8,fontFamily:"Share Tech Mono",fontSize:11}} labelStyle={{color:"rgba(255,255,255,.6)"}}
                    formatter={(v,_,p)=>[`${v}% (${p.payload.done}/${tasks.length}件)`,"達成率"]}/>
                  <Bar dataKey="pct" radius={[4,4,0,0]}>
                    {reportData.map((d,i)=><Cell key={i} fill={d.pct>=80?"#00ff88":d.pct>=50?"#ff9f00":"#ff4466"} opacity={0.8}/>)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            {/* Per-task ranking */}
            <div className="sl" style={{marginTop:20}}>タスク別累計達成数</div>
            {[...tasks].sort((a,b)=>(gs.tasks[b.id]?.totalDone||0)-(gs.tasks[a.id]?.totalDone||0)).map((t,i)=>{
              const done=gs.tasks[t.id]?.totalDone||0;
              const cc=CAT_COLORS[t.category];
              return (
                <div key={t.id} style={{display:"flex",alignItems:"center",gap:10,marginBottom:9}}>
                  <div className="rf" style={{fontSize:14,color:"rgba(255,255,255,.22)",width:18}}>{i+1}</div>
                  <span style={{fontSize:14}}>{t.icon}</span>
                  <div style={{flex:1}}>
                    <div style={{display:"flex",justifyContent:"space-between",marginBottom:3}}>
                      <span className="rf" style={{fontSize:12}}>{t.label}</span>
                      <span className="rf" style={{fontSize:14,color:cc}}>{done}回</span>
                    </div>
                    <div style={{height:4,borderRadius:2,background:"rgba(255,255,255,.07)",overflow:"hidden"}}>
                      <div style={{height:"100%",width:`${(done/maxDone)*100}%`,background:cc,borderRadius:2,transition:"width .6s ease"}}/>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ── BADGES ── */}
        {tab==="badges"&&(
          <div>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16}}>
              <div className="sl" style={{marginBottom:0}}>バッジ</div>
              <span className="mf" style={{fontSize:11,color:"rgba(255,255,255,.35)"}}>{badges.length} / {BADGES.length} 獲得</span>
            </div>
            {/* progress bar */}
            <div className="xpbar" style={{marginBottom:20}}>
              <div className="xpfil" style={{width:`${Math.round((badges.length/BADGES.length)*100)}%`,background:"linear-gradient(90deg,#ffcc00,#ff9f00)"}}/>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:10}}>
              {BADGES.map(b=>{
                const on=badges.includes(b.id);
                return (
                  <div key={b.id} className={`badge-card ${on?"on":"off"}`}>
                    <div style={{fontSize:32,marginBottom:6}}>{b.icon}</div>
                    <div className="rf" style={{fontSize:13,color:on?b.color:"rgba(255,255,255,.3)",marginBottom:3}}>{b.name}</div>
                    <div className="mf" style={{fontSize:10,color:"rgba(255,255,255,.3)",lineHeight:1.4}}>{b.desc}</div>
                    {on&&<div className="mf" style={{fontSize:9,color:"rgba(0,255,136,.5)",marginTop:6}}>✓ 獲得済み</div>}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── SETTINGS ── */}
        {tab==="settings"&&(
          <div>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
              <div className="sl" style={{marginBottom:0}}>タスク管理</div>
              <button className="tab-sw" style={{fontSize:11}} onClick={()=>setEditMode(!editMode)}>
                {editMode?"完了":"編集"}
              </button>
            </div>
            <div style={{display:"flex",flexDirection:"column",gap:6,marginBottom:22}}>
              {tasks.map((t,i)=>{
                const cc=CAT_COLORS[t.category];
                const isDragging = dragIdx===i;
                const isOver = dragOverIdx===i && dragIdx!==null && dragIdx!==i;
                return (
                  <div key={t.id}
                    className="card"
                    onTouchStart={e=>handleTouchStart(e,i)}
                    onTouchMove={handleTouchMove}
                    onTouchEnd={handleTouchEnd}
                    style={{display:"flex",alignItems:"center",gap:10,padding:"10px 12px",
                      opacity: isDragging ? 0.35 : 1,
                      borderColor: isOver ? "rgba(0,255,136,.6)" : "rgba(255,255,255,.07)",
                      borderTopWidth: isOver ? 2 : 1,
                      borderTopColor: isOver ? "#00ff88" : "rgba(255,255,255,.07)",
                      transform: isDragging ? "scale(1.03)" : "scale(1)",
                      boxShadow: isDragging ? "0 8px 24px rgba(0,0,0,.5)" : "none",
                      transition: isDragging ? "none" : "all .15s",
                      touchAction: editMode ? "none" : "auto",
                      userSelect: "none",
                      WebkitUserSelect: "none",
                    }}>
                    {editMode && (
                      <span style={{fontSize:18,color:"rgba(255,255,255,.35)",flexShrink:0,cursor:"grab",padding:"0 2px"}}>⠿</span>
                    )}
                    <span style={{fontSize:16}}>{t.icon}</span>
                    <div style={{flex:1}}>
                      <div className="rf" style={{fontSize:13}}>{t.label}</div>
                      <div className="mf" style={{fontSize:10,color:cc}}>{CAT_LABELS[t.category]}</div>
                    </div>
                    {editMode&&(
                      <button className="del" onTouchEnd={e=>{e.stopPropagation();handleDel(t.id);}} onClick={()=>handleDel(t.id)}>✕</button>
                    )}
                  </div>
                );
              })}
              {editMode && <div className="mf" style={{textAlign:"center",fontSize:10,color:"rgba(255,255,255,.2)",marginTop:4}}>⠿ を長押しスワイプで並び替え</div>}
            </div>

            {/* Add task */}
            <div className="sl">新しいタスクを追加</div>
            <div className="card" style={{display:"flex",flexDirection:"column",gap:12}}>
              <input className="inp" placeholder="タスク名を入力…" value={addLbl} onChange={e=>setAddLbl(e.target.value)} onKeyDown={e=>e.key==="Enter"&&handleAdd()}/>
              <div>
                <div className="mf" style={{fontSize:10,color:"rgba(255,255,255,.3)",marginBottom:6}}>アイコン</div>
                <div style={{display:"flex",flexWrap:"wrap",gap:4}}>
                  {ICON_OPT.map(ic=><button key={ic} className={`ico${addIco===ic?" sel":""}`} onClick={()=>setAddIco(ic)}>{ic}</button>)}
                </div>
              </div>
              <div>
                <div className="mf" style={{fontSize:10,color:"rgba(255,255,255,.3)",marginBottom:6}}>カテゴリー</div>
                <div style={{display:"flex",gap:6,flexWrap:"wrap"}}>
                  {Object.entries(CAT_LABELS).map(([k,v])=>(
                    <button key={k} className="catb" onClick={()=>setAddCat(k)}
                      style={addCat===k?{borderColor:CAT_COLORS[k],color:CAT_COLORS[k],background:`${CAT_COLORS[k]}18`}:{}}>
                      {v}
                    </button>
                  ))}
                </div>
              </div>
              <button className="addbt" onClick={handleAdd} disabled={!addLbl.trim()}>＋ タスクを追加</button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Nav */}
      <div style={{position:"fixed",bottom:0,left:0,right:0,background:"rgba(6,8,16,.96)",borderTop:"1px solid rgba(255,255,255,.08)",display:"flex",zIndex:100,backdropFilter:"blur(12px)"}}>
        {[
          ["home",     "🏠","ホーム"],
          ["calendar", "📅","カレンダー"],
          ["report",   "📊","レポート"],
          ["badges",   "🏆","バッジ"],
          ["settings", "⚙️","設定"],
        ].map(([id,ic,lb])=>(
          <button key={id} className={`nav${tab===id?" on":""}`} onClick={()=>setTab(id)}>
            <span style={{fontSize:20}}>{ic}</span>
            <span>{lb}</span>
            {id==="badges"&&badges.length>0&&(
              <span style={{position:"absolute",top:6,right:"calc(50% - 20px)",background:"#ff4466",borderRadius:10,width:15,height:15,fontSize:9,display:"flex",alignItems:"center",justifyContent:"center",fontFamily:"monospace",color:"#fff"}}>
                {badges.length}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
