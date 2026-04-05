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

export default function ManagePreAuths({ account, web3 }) {
  const navigate = useNavigate();

  const [preAuths,   setPreAuths]   = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [filter,     setFilter]     = useState("Requested");
  const [selected,   setSelected]   = useState(null);
  const [approvedAmt,setApprovedAmt]= useState("");
  const [rejectReason,setRejectReason]=useState("");
  const [acting,     setActing]     = useState(false);
  const [error,      setError]      = useState("");
  const [success,    setSuccess]    = useState("");

  const fmt = (wei) => parseFloat(web3.utils.fromWei(wei.toString(), "ether")).toFixed(4);
  const fmtDate = (ts) => ts === "0" || ts === 0 ? "—" : new Date(Number(ts) * 1000).toLocaleDateString("en-IN", { day:"2-digit", month:"short", year:"numeric" });

  const loadPreAuths = useCallback(async () => {
    setLoading(true);
    try {
      const cc  = new web3.eth.Contract(ClaimContract.abi, CLAIM_CONTRACT_ADDRESS);
      const ids = await cc.methods.getAllPreAuths().call();
      const list = await Promise.all(ids.map(id => cc.methods.getPreAuth(id).call()));
      setPreAuths(list.reverse());
    } catch (err) { setError("Failed to load: " + err.message); }
    setLoading(false);
  }, [web3]);

  useEffect(() => { loadPreAuths(); }, [loadPreAuths]);

  const filtered = preAuths.filter(p => filter === "All" || p.status === filter);

  const handleApprove = async () => {
    if (!approvedAmt || parseFloat(approvedAmt) <= 0) { setError("Enter a valid approved amount!"); return; }
    setActing(true); setError(""); setSuccess("");
    try {
      const cc  = new web3.eth.Contract(ClaimContract.abi, CLAIM_CONTRACT_ADDRESS);
      const wei = web3.utils.toWei(approvedAmt, "ether");
      await cc.methods.approvePreAuth(selected.preAuthId, wei).send({ from: account });
      setSuccess(`Pre-auth PA-${selected.preAuthId} approved for ${approvedAmt} ETH.`);
      setSelected(null); setApprovedAmt("");
      loadPreAuths();
    } catch (err) { setError("Error: " + err.message); }
    setActing(false);
  };

  const handleReject = async () => {
    if (!rejectReason.trim()) { setError("Enter a rejection reason!"); return; }
    setActing(true); setError(""); setSuccess("");
    try {
      const cc = new web3.eth.Contract(ClaimContract.abi, CLAIM_CONTRACT_ADDRESS);
      await cc.methods.rejectPreAuth(selected.preAuthId, rejectReason).send({ from: account });
      setSuccess(`Pre-auth PA-${selected.preAuthId} rejected.`);
      setSelected(null); setRejectReason("");
      loadPreAuths();
    } catch (err) { setError("Error: " + err.message); }
    setActing(false);
  };

  const counts = {
    All:       preAuths.length,
    Requested: preAuths.filter(p => p.status === "Requested").length,
    Approved:  preAuths.filter(p => p.status === "Approved").length,
    Rejected:  preAuths.filter(p => p.status === "Rejected").length,
    Used:      preAuths.filter(p => p.status === "Used").length,
  };

  return (
    <div style={S.page}>
      {/* TOPBAR */}
      <div style={S.topbar}>
        <div style={S.brand}>
          <div style={S.logo}>M</div>
          <div>
            <div style={S.brandName}>MedInsure</div>
            <div style={S.brandSub}>Insurer Portal</div>
          </div>
        </div>
        <span style={S.pageTag}>Manage Pre-Authorizations</span>
        <div style={S.topRight}>
          <div style={S.walletPill}><div style={S.dot}/>{account?.slice(0,8)}...{account?.slice(-6)}</div>
          <button style={S.backBtn} onClick={() => navigate("/insurer")}>← Dashboard</button>
        </div>
      </div>

      <div style={S.body}>
        <div style={S.pageHead}>
          <div style={S.secLabel}>PRE-AUTHORIZATION MANAGEMENT</div>
          <h1 style={S.title}>Review & Approve Pre-Auth Requests</h1>
          <p style={S.sub}>Hospitals submit pre-auth requests before patient admission. Approve with an authorized amount or reject with a reason.</p>
        </div>

        {error   && <div style={S.alertRed}>{error}</div>}
        {success && <div style={S.alertGreen}>{success}</div>}

        {/* FILTER TABS */}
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
          <div style={S.centered}>Loading pre-authorizations...</div>
        ) : filtered.length === 0 ? (
          <div style={S.empty}>No {filter === "All" ? "" : filter.toLowerCase()} pre-authorization requests found.</div>
        ) : (
          <div style={S.list}>
            {filtered.map(pa => {
              const sc = STATUS_COLORS[pa.status] || STATUS_COLORS.Expired;
              return (
                <div key={pa.preAuthId} style={S.card}>
                  <div style={S.cardTop}>
                    <div style={S.refBadge}>PA-{pa.preAuthId}</div>
                    <span style={{...S.statusBadge, background:sc.bg, color:sc.color, border:`1px solid ${sc.border}`}}>{pa.status}</span>
                  </div>

                  <div style={S.cardGrid}>
                    <div style={S.infoItem}><span style={S.infoLbl}>Patient</span><span style={S.infoVal}>{pa.patientName}</span></div>
                    <div style={S.infoItem}><span style={S.infoLbl}>Hospital</span><span style={S.infoVal}>{pa.hospitalName}</span></div>
                    <div style={S.infoItem}><span style={S.infoLbl}>Proposed Treatment</span><span style={S.infoVal}>{pa.proposedTreatment}</span></div>
                    <div style={S.infoItem}><span style={S.infoLbl}>Diagnosis</span><span style={S.infoVal}>{pa.diagnosis}</span></div>
                    <div style={S.infoItem}><span style={S.infoLbl}>Estimated Amount</span><span style={{...S.infoVal, color:"#1565c0", fontWeight:"800"}}>{fmt(pa.estimatedAmount)} ETH</span></div>
                    {pa.status === "Approved" || pa.status === "Used" ? (
                      <div style={S.infoItem}><span style={S.infoLbl}>Approved Amount</span><span style={{...S.infoVal, color:"#2e7d32", fontWeight:"800"}}>{fmt(pa.approvedAmount)} ETH</span></div>
                    ) : null}
                    <div style={S.infoItem}><span style={S.infoLbl}>Requested On</span><span style={S.infoVal}>{fmtDate(pa.requestedOn)}</span></div>
                    <div style={S.infoItem}><span style={S.infoLbl}>Valid Until</span><span style={S.infoVal}>{fmtDate(pa.validUntil)}</span></div>
                    {pa.rejectionReason && (
                      <div style={{...S.infoItem, gridColumn:"1/-1"}}>
                        <span style={S.infoLbl}>Rejection Reason</span>
                        <span style={{...S.infoVal, color:"#c62828"}}>{pa.rejectionReason}</span>
                      </div>
                    )}
                  </div>

                  {pa.status === "Requested" && (
                    <button style={S.reviewBtn} onClick={() => { setSelected(pa); setError(""); setSuccess(""); setApprovedAmt(fmt(pa.estimatedAmount)); setRejectReason(""); }}>
                      Review & Decide →
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* DECISION MODAL */}
        {selected && (
          <div style={S.overlay}>
            <div style={S.modal}>
              <div style={S.modalTitle}>Review Pre-Authorization</div>
              <div style={S.modalRef}>PA-{selected.preAuthId}</div>

              <div style={S.modalGrid}>
                <div style={S.infoItem}><span style={S.infoLbl}>Patient</span><span style={S.infoVal}>{selected.patientName}</span></div>
                <div style={S.infoItem}><span style={S.infoLbl}>Hospital</span><span style={S.infoVal}>{selected.hospitalName}</span></div>
                <div style={S.infoItem}><span style={S.infoLbl}>Treatment</span><span style={S.infoVal}>{selected.proposedTreatment}</span></div>
                <div style={S.infoItem}><span style={S.infoLbl}>Diagnosis</span><span style={S.infoVal}>{selected.diagnosis}</span></div>
                <div style={S.infoItem}><span style={S.infoLbl}>Estimated</span><span style={{...S.infoVal, color:"#1565c0", fontWeight:"800"}}>{fmt(selected.estimatedAmount)} ETH</span></div>
              </div>

              <div style={S.divider}/>

              {/* APPROVE */}
              <div style={S.modalSection}>
                <div style={S.modalSectionTitle}>Approve</div>
                <div style={S.fGroup}>
                  <label style={S.fLabel}>Authorized Amount (ETH)</label>
                  <input style={S.fInput} type="number" step="0.0001" placeholder="e.g., 0.45"
                    value={approvedAmt} onChange={e => setApprovedAmt(e.target.value)} />
                  <span style={S.hint}>This is the maximum the hospital can claim for this treatment.</span>
                </div>
                <button style={{...S.btnGreen, opacity: acting?0.6:1}} onClick={handleApprove} disabled={acting}>
                  {acting ? "Processing..." : "OK Approve Pre-Authorization"}
                </button>
              </div>

              <div style={S.divider}/>

              {/* REJECT */}
              <div style={S.modalSection}>
                <div style={S.modalSectionTitle}>Reject</div>
                <div style={S.fGroup}>
                  <label style={S.fLabel}>Rejection Reason</label>
                  <input style={S.fInput} type="text" placeholder="e.g., Treatment not covered under this policy"
                    value={rejectReason} onChange={e => setRejectReason(e.target.value)} />
                </div>
                <button style={{...S.btnRed, opacity: acting?0.6:1}} onClick={handleReject} disabled={acting}>
                  {acting ? "Processing..." : "X Reject Pre-Authorization"}
                </button>
              </div>

              {error && <div style={{...S.alertRed, marginTop:"12px"}}>{error}</div>}

              <button style={S.closeBtn} onClick={() => { setSelected(null); setError(""); }}>Cancel</button>
            </div>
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
  pageTag:    { flex:1, textAlign:"center", fontSize:"13px", fontWeight:"700", color:"#3a4a6b", background:"#eef3fb", padding:"5px 14px", borderRadius:"5px", maxWidth:"300px", margin:"0 auto" },
  topRight:   { display:"flex", alignItems:"center", gap:"10px" },
  walletPill: { display:"flex", alignItems:"center", gap:"6px", background:"#eef3fb", border:"1px solid #c5d5e8", borderRadius:"20px", padding:"5px 12px", fontSize:"12px", color:"#1a237e", fontWeight:"700" },
  dot:        { width:"7px", height:"7px", borderRadius:"50%", background:"#2e7d32" },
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
  reviewBtn:  { background:"#1565c0", color:"#fff", border:"none", padding:"9px 20px", borderRadius:"7px", fontSize:"13px", fontWeight:"700", cursor:"pointer" },
  centered:   { textAlign:"center", padding:"60px", color:"#7a8aa8", fontSize:"14px" },
  empty:      { textAlign:"center", padding:"60px", color:"#7a8aa8", fontSize:"14px" },
  alertRed:   { background:"#ffebee", color:"#c62828", border:"1px solid #ef9a9a", borderRadius:"8px", padding:"12px 16px", marginBottom:"14px", fontSize:"13px" },
  alertGreen: { background:"#e8f5e9", color:"#2e7d32", border:"1px solid #a5d6a7", borderRadius:"8px", padding:"12px 16px", marginBottom:"14px", fontSize:"13px" },
  overlay:    { position:"fixed", inset:0, background:"rgba(0,0,0,0.5)", display:"flex", alignItems:"center", justifyContent:"center", zIndex:500, padding:"20px" },
  modal:      { background:"#fff", borderRadius:"14px", padding:"28px", width:"100%", maxWidth:"520px", maxHeight:"90vh", overflowY:"auto", boxShadow:"0 20px 60px rgba(0,0,0,0.2)" },
  modalTitle: { fontSize:"18px", fontWeight:"800", color:"#0d1b35", marginBottom:"4px" },
  modalRef:   { fontSize:"22px", fontWeight:"900", color:"#1565c0", fontFamily:"monospace", letterSpacing:"2px", marginBottom:"16px" },
  modalGrid:  { display:"grid", gridTemplateColumns:"repeat(2, 1fr)", gap:"12px", marginBottom:"16px" },
  divider:    { borderTop:"1px solid #eef3fb", margin:"16px 0" },
  modalSection:{ marginBottom:"8px" },
  modalSectionTitle:{ fontSize:"12px", fontWeight:"800", color:"#3a4a6b", letterSpacing:"0.8px", marginBottom:"10px", textTransform:"uppercase" },
  fGroup:     { display:"flex", flexDirection:"column", gap:"5px", marginBottom:"10px" },
  fLabel:     { fontSize:"12px", fontWeight:"700", color:"#3a4a6b" },
  fInput:     { padding:"9px 12px", border:"1px solid #dde3ef", borderRadius:"7px", fontSize:"13px" },
  hint:       { fontSize:"11px", color:"#9aabb8", fontStyle:"italic" },
  btnGreen:   { width:"100%", background:"#2e7d32", color:"#fff", border:"none", padding:"11px", borderRadius:"8px", fontSize:"13px", fontWeight:"700", cursor:"pointer" },
  btnRed:     { width:"100%", background:"#c62828", color:"#fff", border:"none", padding:"11px", borderRadius:"8px", fontSize:"13px", fontWeight:"700", cursor:"pointer" },
  closeBtn:   { width:"100%", background:"#fff", color:"#5a6a88", border:"2px solid #dde3ef", padding:"10px", borderRadius:"8px", fontSize:"13px", fontWeight:"700", cursor:"pointer", marginTop:"12px" },
};
