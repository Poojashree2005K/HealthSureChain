import React, { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import ClaimContract from "../../contracts/ClaimContract.json";

const CLAIM_CONTRACT_ADDRESS = "0xeB819c468455fcC4c219F3f55b71C28385eD6C76";

const STATUS_COLORS = {
  Requested: { bg:"#fff8e1", color:"#e65100", border:"#ffe082" },
  Approved:  { bg:"#e8f5e9", color:"#2e7d32", border:"#a5d6a7" },
  Rejected:  { bg:"#ffebee", color:"#c62828", border:"#ef9a9a" },
  Used:      { bg:"#e3f2fd", color:"#1565c0", border:"#90caf9" },
  Expired:   { bg:"#f3f4f6", color:"#9ca3af", border:"#e5e7eb" },
};

export default function HospitalPreAuths({ account, web3 }) {
  const navigate = useNavigate();
  const [preAuths, setPreAuths] = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [filter,   setFilter]   = useState("All");
  const [error,    setError]    = useState("");

  const fmt     = (wei) => parseFloat(web3.utils.fromWei(wei.toString(), "ether")).toFixed(4);
  const fmtDate = (ts)  => ts === "0" || ts === 0 ? "—" : new Date(Number(ts) * 1000).toLocaleDateString("en-IN", { day:"2-digit", month:"short", year:"numeric" });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const cc   = new web3.eth.Contract(ClaimContract.abi, CLAIM_CONTRACT_ADDRESS);
      const ids  = await cc.methods.getHospitalPreAuths(account).call();
      const list = await Promise.all(ids.map(id => cc.methods.getPreAuth(id).call()));
      setPreAuths(list.reverse());
    } catch (err) { setError("Failed to load: " + err.message); }
    setLoading(false);
  }, [web3, account]);

  useEffect(() => { load(); }, [load]);

  const filtered = preAuths.filter(p => filter === "All" || p.status === filter);

  const counts = {
    All:       preAuths.length,
    Requested: preAuths.filter(p => p.status === "Requested").length,
    Approved:  preAuths.filter(p => p.status === "Approved").length,
    Rejected:  preAuths.filter(p => p.status === "Rejected").length,
    Used:      preAuths.filter(p => p.status === "Used").length,
  };

  return (
    <div style={S.page}>
      <div style={S.topbar}>
        <div style={S.brand}>
          <div style={S.logo}>M</div>
          <div>
            <div style={S.brandName}>MedInsure</div>
            <div style={S.brandSub}>Hospital Portal</div>
          </div>
        </div>
        <span style={S.pageTag}>My Pre-Authorizations</span>
        <div style={S.topRight}>
          <div style={S.walletPill}><div style={S.dot}/>{account?.slice(0,8)}...{account?.slice(-6)}</div>
          <button style={S.actionBtn} onClick={() => navigate("/hospital/request-preauth")}>+ New Pre-Auth</button>
          <button style={S.backBtn}   onClick={() => navigate("/hospital/dashboard")}>← Dashboard</button>
        </div>
      </div>

      <div style={S.body}>
        <div style={S.pageHead}>
          <div style={S.secLabel}>PRE-AUTHORIZATION TRACKER</div>
          <h1 style={S.title}>My Pre-Authorization Requests</h1>
          <p style={S.sub}>Track all pre-auth requests. Approved pre-auths can be used when submitting a claim.</p>
        </div>

        {error && <div style={S.alertRed}>{error}</div>}

        <div style={S.tabRow}>
          {["All","Requested","Approved","Rejected","Used"].map(t => (
            <button key={t} onClick={() => setFilter(t)} style={{
              ...S.tab,
              background: filter === t ? "#1565c0" : "#fff",
              color:      filter === t ? "#fff"    : "#1565c0",
              border:     "2px solid #1565c0",
            }}>
              {t} <span style={{...S.tabCount, background: filter===t?"rgba(255,255,255,0.2)":"#eef3fb", color: filter===t?"#fff":"#1565c0"}}>{counts[t] ?? 0}</span>
            </button>
          ))}
        </div>

        {loading ? (
          <div style={S.centered}>Loading...</div>
        ) : filtered.length === 0 ? (
          <div style={S.empty}>
            <div style={{fontSize:"40px", marginBottom:"12px"}}>List</div>
            <div>No {filter === "All" ? "" : filter.toLowerCase()} pre-authorization requests found.</div>
            <button style={{...S.actionBtn, marginTop:"16px"}} onClick={() => navigate("/hospital/request-preauth")}>Request Pre-Authorization</button>
          </div>
        ) : (
          <div style={S.list}>
            {filtered.map(pa => {
              const sc      = STATUS_COLORS[pa.status] || STATUS_COLORS.Expired;
              const isValid = pa.status === "Approved" && Number(pa.validUntil) * 1000 > Date.now();
              return (
                <div key={pa.preAuthId} style={S.card}>
                  <div style={S.cardTop}>
                    <div style={S.refBadge}>PA-{pa.preAuthId}</div>
                    <div style={{display:"flex", alignItems:"center", gap:"8px"}}>
                      <span style={{...S.statusBadge, background:sc.bg, color:sc.color, border:`1px solid ${sc.border}`}}>{pa.status}</span>
                      {isValid && <span style={{fontSize:"11px", color:"#2e7d32", fontWeight:"700"}}>Valid until {fmtDate(pa.validUntil)}</span>}
                    </div>
                  </div>

                  <div style={S.cardGrid}>
                    <div style={S.infoItem}><span style={S.infoLbl}>Patient</span><span style={S.infoVal}>{pa.patientName}</span></div>
                    <div style={S.infoItem}><span style={S.infoLbl}>Treatment</span><span style={S.infoVal}>{pa.proposedTreatment}</span></div>
                    <div style={S.infoItem}><span style={S.infoLbl}>Diagnosis</span><span style={S.infoVal}>{pa.diagnosis}</span></div>
                    <div style={S.infoItem}><span style={S.infoLbl}>Estimated</span><span style={{...S.infoVal, color:"#1565c0"}}>{fmt(pa.estimatedAmount)} ETH</span></div>
                    {(pa.status === "Approved" || pa.status === "Used") && (
                      <div style={S.infoItem}><span style={S.infoLbl}>Approved Amount</span><span style={{...S.infoVal, color:"#2e7d32", fontWeight:"800"}}>{fmt(pa.approvedAmount)} ETH</span></div>
                    )}
                    <div style={S.infoItem}><span style={S.infoLbl}>Requested On</span><span style={S.infoVal}>{fmtDate(pa.requestedOn)}</span></div>
                    {pa.rejectionReason && (
                      <div style={{...S.infoItem, gridColumn:"1/-1"}}>
                        <span style={S.infoLbl}>Rejection Reason</span>
                        <span style={{...S.infoVal, color:"#c62828"}}>{pa.rejectionReason}</span>
                      </div>
                    )}
                  </div>

                  {isValid && (
                    <button style={S.useBtn}
                      onClick={() => navigate("/hospital/submit-claim", { state: { preAuthId: pa.preAuthId, patientAddress: pa.patientAddress, approvedAmount: fmt(pa.approvedAmount) } })}>
                      Use This Pre-Auth to Submit Claim →
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

const S = {
  page:       { background:"#f4f7fc", minHeight:"100vh", fontFamily:"Arial, sans-serif", color:"#1a237e" },
  topbar:     { background:"#fff", borderBottom:"1px solid #dde3ef", height:"64px", padding:"0 32px", display:"flex", alignItems:"center", gap:"16px", position:"sticky", top:0, zIndex:100, boxShadow:"0 1px 4px rgba(0,0,0,0.05)" },
  brand:      { display:"flex", alignItems:"center", gap:"10px" },
  logo:       { width:"36px", height:"36px", background:"#1565c0", borderRadius:"8px", color:"#fff", fontSize:"18px", fontWeight:"900", display:"flex", alignItems:"center", justifyContent:"center" },
  brandName:  { fontSize:"15px", fontWeight:"800", color:"#1a237e" },
  brandSub:   { fontSize:"10px", color:"#8fa0c0" },
  pageTag:    { flex:1, textAlign:"center", fontSize:"13px", fontWeight:"700", color:"#3a4a6b", background:"#eef3fb", padding:"5px 14px", borderRadius:"5px", maxWidth:"280px", margin:"0 auto" },
  topRight:   { display:"flex", alignItems:"center", gap:"10px" },
  walletPill: { display:"flex", alignItems:"center", gap:"6px", background:"#eef3fb", border:"1px solid #c5d5e8", borderRadius:"20px", padding:"5px 12px", fontSize:"12px", color:"#1a237e", fontWeight:"700" },
  dot:        { width:"7px", height:"7px", borderRadius:"50%", background:"#2e7d32" },
  actionBtn:  { background:"#1565c0", color:"#fff", border:"none", padding:"8px 16px", borderRadius:"7px", fontSize:"12px", fontWeight:"700", cursor:"pointer" },
  backBtn:    { background:"#fff", color:"#1565c0", border:"2px solid #1565c0", padding:"6px 14px", borderRadius:"6px", cursor:"pointer", fontSize:"12px", fontWeight:"700" },
  body:       { maxWidth:"900px", margin:"0 auto", padding:"36px 20px 60px" },
  pageHead:   { textAlign:"center", marginBottom:"28px" },
  secLabel:   { display:"inline-block", background:"#e3eaf5", color:"#1565c0", padding:"4px 12px", borderRadius:"3px", fontSize:"11px", fontWeight:"800", letterSpacing:"1.2px", marginBottom:"10px" },
  title:      { fontSize:"26px", fontWeight:"700", color:"#0d1b35", margin:"0 0 8px" },
  sub:        { fontSize:"13px", color:"#7a8aa8" },
  tabRow:     { display:"flex", gap:"8px", marginBottom:"20px", flexWrap:"wrap" },
  tab:        { padding:"8px 16px", borderRadius:"6px", fontSize:"12px", fontWeight:"700", cursor:"pointer", display:"flex", alignItems:"center", gap:"6px" },
  tabCount:   { padding:"2px 7px", borderRadius:"10px", fontSize:"11px", fontWeight:"800" },
  list:       { display:"flex", flexDirection:"column", gap:"14px" },
  card:       { background:"#fff", borderRadius:"12px", padding:"20px 24px", boxShadow:"0 1px 8px rgba(0,0,0,0.06)", border:"1px solid #dde3ef" },
  cardTop:    { display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:"14px" },
  refBadge:   { fontSize:"16px", fontWeight:"900", color:"#1565c0", fontFamily:"monospace", letterSpacing:"1px" },
  statusBadge:{ fontSize:"11px", fontWeight:"700", padding:"4px 12px", borderRadius:"20px" },
  cardGrid:   { display:"grid", gridTemplateColumns:"repeat(3, 1fr)", gap:"12px", marginBottom:"14px" },
  infoItem:   { display:"flex", flexDirection:"column", gap:"3px" },
  infoLbl:    { fontSize:"11px", color:"#7a8aa8", fontWeight:"600" },
  infoVal:    { fontSize:"13px", color:"#1a237e", fontWeight:"600" },
  useBtn:     { background:"#2e7d32", color:"#fff", border:"none", padding:"9px 20px", borderRadius:"7px", fontSize:"13px", fontWeight:"700", cursor:"pointer" },
  centered:   { textAlign:"center", padding:"60px", color:"#7a8aa8" },
  empty:      { textAlign:"center", padding:"60px", color:"#7a8aa8", fontSize:"14px" },
  alertRed:   { background:"#ffebee", color:"#c62828", border:"1px solid #ef9a9a", borderRadius:"8px", padding:"12px 16px", marginBottom:"14px", fontSize:"13px" },
};
