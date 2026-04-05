import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import ClaimContract  from "../../contracts/ClaimContract.json";
import PolicyContract from "../../contracts/PolicyContract.json";
import UserRegistry   from "../../contracts/UserRegistry.json";

const CLAIM_CONTRACT_ADDRESS  = "0xeB819c468455fcC4c219F3f55b71C28385eD6C76";
const POLICY_CONTRACT_ADDRESS = "0x6f7225B3a7c8C9065958fAB34Fe26A465489D581";
const USER_REGISTRY_ADDRESS   = "0xf17ad0e77ec2a32AA3Ccae9AADdCEb6763F1e38B";

export default function RequestPreAuth({ account, web3 }) {
  const navigate = useNavigate();

  const [patientAddress, setPatientAddress] = useState("");
  const [patientInfo,    setPatientInfo]    = useState(null);
  const [policyInfo,     setPolicyInfo]     = useState(null);
  const [searching,      setSearching]      = useState(false);
  const [searchError,    setSearchError]    = useState("");

  const [form, setForm] = useState({
    proposedTreatment: "",
    diagnosis:         "",
    estimatedAmount:   "",
  });

  const [submitting, setSubmitting] = useState(false);
  const [error,      setError]      = useState("");
  const [success,    setSuccess]    = useState("");
  const [preAuthRef, setPreAuthRef] = useState(null);

  // payout preview
  const [preview, setPreview] = useState(null);

  const fmt = (wei) => parseFloat(web3.utils.fromWei(wei.toString(), "ether")).toFixed(4);

  const lookupPatient = async () => {
    setSearchError(""); setPatientInfo(null); setPolicyInfo(null); setPreview(null);
    if (!web3.utils.isAddress(patientAddress)) { setSearchError("Invalid wallet address!"); return; }
    setSearching(true);
    try {
      const uc = new web3.eth.Contract(UserRegistry.abi, USER_REGISTRY_ADDRESS);
      const pc = new web3.eth.Contract(PolicyContract.abi, POLICY_CONTRACT_ADDRESS);
      const isReg = await uc.methods.checkPatientRegistered(patientAddress).call();
      if (!isReg) { setSearchError("Patient not registered!"); setSearching(false); return; }
      const patient = await uc.methods.getPatient(patientAddress).call();
      if (patient.status !== "Approved") { setSearchError("Patient KYC not approved!"); setSearching(false); return; }
      setPatientInfo(patient);
      const hasSub = await pc.methods.checkActivePolicy(patientAddress).call();
      if (!hasSub) { setSearchError("Patient has no active policy!"); setSearching(false); return; }
      const sub    = await pc.methods.getSubscription(patientAddress).call();
      const policy = await pc.methods.getPolicy(sub.policyId).call();
      setPolicyInfo({ ...sub, coverageLimit: policy.coverageLimit, copayPercentage: policy.copayPercentage, deductible: policy.deductible });
    } catch (err) { setSearchError("Error: " + err.message); }
    setSearching(false);
  };

  // live payout preview as user types estimated amount
  useEffect(() => {
    if (!form.estimatedAmount || !policyInfo) { setPreview(null); return; }
    const amt        = parseFloat(form.estimatedAmount);
    const deductible = parseFloat(fmt(policyInfo.deductible));
    const copayPct   = parseInt(policyInfo.copayPercentage.toString());
    const afterDed   = Math.max(0, amt - deductible);
    const copay      = (afterDed * copayPct) / 100;
    setPreview({
      estimated:   amt,
      deductible:  Math.min(amt, deductible),
      copay,
      patientPays: Math.min(amt, deductible) + copay,
      insurerPays: afterDed - copay,
    });
  }, [form.estimatedAmount, policyInfo]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(""); setSuccess(""); setSubmitting(true);
    try {
      const cc = new web3.eth.Contract(ClaimContract.abi, CLAIM_CONTRACT_ADDRESS);
      const estimatedWei = web3.utils.toWei(form.estimatedAmount, "ether");
      const tx = await cc.methods.requestPreAuth(
        patientAddress,
        form.proposedTreatment,
        form.diagnosis,
        estimatedWei
      ).send({ from: account });

      // extract preAuthId from event
      const event = tx.events?.PreAuthRequested;
      const id    = event?.returnValues?.preAuthId || "—";
      setPreAuthRef(id);
      setSuccess(`Pre-authorization request submitted! Reference ID: PA-${id}`);
    } catch (err) { setError("Error: " + err.message); }
    setSubmitting(false);
  };

  return (
    <div style={S.page}>
      {/* TOPBAR */}
      <div style={S.topbar}>
        <div style={S.brand}>
          <div style={S.logo}>M</div>
          <div>
            <div style={S.brandName}>MedInsure</div>
            <div style={S.brandSub}>Hospital Portal</div>
          </div>
        </div>
        <span style={S.pageTag}>Request Pre-Authorization</span>
        <div style={S.topRight}>
          <div style={S.walletPill}><div style={S.dot}/>{account?.slice(0,8)}...{account?.slice(-6)}</div>
          <button style={S.backBtn} onClick={() => navigate("/hospital/dashboard")}>← Dashboard</button>
        </div>
      </div>

      <div style={S.body}>
        <div style={S.pageHead}>
          <div style={S.secLabel}>PRE-AUTHORIZATION</div>
          <h1 style={S.title}>Request Treatment Pre-Authorization</h1>
          <p style={S.sub}>Submit a pre-auth request before patient admission. The insurer will approve and set the authorized amount on-chain.</p>
        </div>

        {error   && <div style={S.alertRed}><b>!</b> {error}</div>}

        {/* SUCCESS — show reference card */}
        {success && preAuthRef && (
          <div style={S.successCard}>
            <div style={S.successIcon}>OK</div>
            <div style={S.successTitle}>Pre-Authorization Requested</div>
            <div style={S.refBox}>
              <div style={S.refLabel}>Reference Number</div>
              <div style={S.refId}>PA-{preAuthRef}</div>
            </div>
            <p style={S.successNote}>
              The insurer will review and approve or reject this request on-chain.
              Once approved, use this reference number when submitting the actual claim.
            </p>
            <div style={S.successBtns}>
              <button style={S.btnPrimary} onClick={() => navigate("/hospital/pre-auths")}>View My Pre-Auths</button>
              <button style={S.btnGhost}   onClick={() => { setSuccess(""); setPreAuthRef(null); setPatientInfo(null); setPolicyInfo(null); setPatientAddress(""); setForm({ proposedTreatment:"", diagnosis:"", estimatedAmount:"" }); }}>New Request</button>
            </div>
          </div>
        )}

        {!success && (
          <>
            {/* STEP 1 — Find Patient */}
            <div style={S.card}>
              <div style={S.cardTitle}>Step 1 — Find Patient</div>
              <div style={S.searchRow}>
                <input style={S.searchInput} type="text" placeholder="Enter patient wallet address (0x...)"
                  value={patientAddress} onChange={e => setPatientAddress(e.target.value)} />
                <button style={S.searchBtn} onClick={lookupPatient} disabled={searching || !patientAddress}>
                  {searching ? "Searching..." : "Search"}
                </button>
              </div>
              {searchError && <div style={S.alertRed}>{searchError}</div>}

              {patientInfo && (
                <div style={S.patientBox}>
                  <div style={S.patientRow}>
                    <div style={S.infoItem}><span style={S.infoLbl}>Name</span><span style={S.infoVal}>{patientInfo.name}</span></div>
                    <div style={S.infoItem}><span style={S.infoLbl}>Gender</span><span style={S.infoVal}>{patientInfo.gender}</span></div>
                    <div style={S.infoItem}><span style={S.infoLbl}>KYC Status</span><span style={{...S.infoVal, color:"#2e7d32", fontWeight:"700"}}>{patientInfo.status}</span></div>
                  </div>
                  {policyInfo && (
                    <div style={S.policyBox}>
                      <div style={S.policyTitle}>Active Policy</div>
                      <div style={S.patientRow}>
                        <div style={S.infoItem}><span style={S.infoLbl}>Policy</span><span style={S.infoVal}>{policyInfo.policyName}</span></div>
                        <div style={S.infoItem}><span style={S.infoLbl}>Coverage Limit</span><span style={S.infoVal}>{fmt(policyInfo.coverageLimit)} ETH</span></div>
                        <div style={S.infoItem}><span style={S.infoLbl}>Deductible</span><span style={S.infoVal}>{fmt(policyInfo.deductible)} ETH</span></div>
                        <div style={S.infoItem}><span style={S.infoLbl}>Co-pay</span><span style={S.infoVal}>{policyInfo.copayPercentage.toString()}%</span></div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* STEP 2 — Pre-Auth Details */}
            {patientInfo && policyInfo && (
              <form onSubmit={handleSubmit}>
                <div style={S.card}>
                  <div style={S.cardTitle}>Step 2 — Treatment Details</div>
                  <div style={S.formGrid}>
                    <div style={S.fGroup}>
                      <label style={S.fLabel}>Proposed Treatment / Procedure *</label>
                      <input style={S.fInput} type="text" placeholder="e.g., Laparoscopic Cholecystectomy"
                        value={form.proposedTreatment} onChange={e => setForm({...form, proposedTreatment: e.target.value})} required />
                    </div>
                    <div style={S.fGroup}>
                      <label style={S.fLabel}>Primary Diagnosis *</label>
                      <input style={S.fInput} type="text" placeholder="e.g., Acute Cholecystitis"
                        value={form.diagnosis} onChange={e => setForm({...form, diagnosis: e.target.value})} required />
                    </div>
                    <div style={S.fGroup}>
                      <label style={S.fLabel}>Estimated Treatment Cost (ETH) *</label>
                      <input style={S.fInput} type="number" step="0.0001" placeholder="e.g., 0.5"
                        value={form.estimatedAmount} onChange={e => setForm({...form, estimatedAmount: e.target.value})} required />
                    </div>
                  </div>

                  {/* Payout Preview */}
                  {preview && (
                    <div style={S.previewBox}>
                      <div style={S.previewTitle}>Estimated Payout Breakdown</div>
                      <div style={S.previewRow}><span style={S.previewLbl}>Estimated Amount</span><span style={S.previewVal}>{preview.estimated.toFixed(4)} ETH</span></div>
                      <div style={S.previewRow}><span style={S.previewLbl}>Deductible (Patient)</span><span style={{...S.previewVal, color:"#c62828"}}>- {preview.deductible.toFixed(4)} ETH</span></div>
                      <div style={S.previewRow}><span style={S.previewLbl}>Co-pay (Patient)</span><span style={{...S.previewVal, color:"#c62828"}}>- {preview.copay.toFixed(4)} ETH</span></div>
                      <div style={{...S.previewRow, borderTop:"2px solid #dde3ef", marginTop:"6px", paddingTop:"10px"}}>
                        <span style={{...S.previewLbl, fontWeight:"700"}}>Insurer Pays (Estimated)</span>
                        <span style={{...S.previewVal, color:"#1565c0", fontWeight:"800", fontSize:"16px"}}>{preview.insurerPays.toFixed(4)} ETH</span>
                      </div>
                      <div style={S.previewNote}>* Final amount set by insurer on approval. Claim cannot exceed approved amount.</div>
                    </div>
                  )}

                  <button style={{...S.btnPrimary, opacity: submitting ? 0.6 : 1, cursor: submitting ? "not-allowed":"pointer"}}
                    type="submit" disabled={submitting}>
                    {submitting ? "Submitting to Blockchain..." : "Submit Pre-Authorization Request →"}
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
}

const S = {
  page:        { background:"#f4f7fc", minHeight:"100vh", fontFamily:"Arial, sans-serif", color:"#1a237e" },
  topbar:      { background:"#fff", borderBottom:"1px solid #dde3ef", height:"64px", padding:"0 32px", display:"flex", alignItems:"center", gap:"16px", position:"sticky", top:0, zIndex:100, boxShadow:"0 1px 4px rgba(0,0,0,0.05)" },
  brand:       { display:"flex", alignItems:"center", gap:"10px" },
  logo:        { width:"36px", height:"36px", background:"#1565c0", borderRadius:"8px", color:"#fff", fontSize:"18px", fontWeight:"900", display:"flex", alignItems:"center", justifyContent:"center" },
  brandName:   { fontSize:"15px", fontWeight:"800", color:"#1a237e" },
  brandSub:    { fontSize:"10px", color:"#8fa0c0" },
  pageTag:     { flex:1, textAlign:"center", fontSize:"13px", fontWeight:"700", color:"#3a4a6b", background:"#eef3fb", padding:"5px 14px", borderRadius:"5px", maxWidth:"260px", margin:"0 auto" },
  topRight:    { display:"flex", alignItems:"center", gap:"10px" },
  walletPill:  { display:"flex", alignItems:"center", gap:"6px", background:"#eef3fb", border:"1px solid #c5d5e8", borderRadius:"20px", padding:"5px 12px", fontSize:"12px", color:"#1a237e", fontWeight:"700" },
  dot:         { width:"7px", height:"7px", borderRadius:"50%", background:"#2e7d32" },
  backBtn:     { background:"#fff", color:"#1565c0", border:"2px solid #1565c0", padding:"6px 14px", borderRadius:"6px", cursor:"pointer", fontSize:"12px", fontWeight:"700" },
  body:        { maxWidth:"720px", margin:"0 auto", padding:"36px 20px 60px" },
  pageHead:    { textAlign:"center", marginBottom:"28px" },
  secLabel:    { display:"inline-block", background:"#e3eaf5", color:"#1565c0", padding:"4px 12px", borderRadius:"3px", fontSize:"11px", fontWeight:"800", letterSpacing:"1.2px", marginBottom:"10px" },
  title:       { fontSize:"26px", fontWeight:"700", color:"#0d1b35", margin:"0 0 8px" },
  sub:         { fontSize:"13px", color:"#7a8aa8" },
  card:        { background:"#fff", borderRadius:"12px", padding:"24px", marginBottom:"20px", boxShadow:"0 1px 8px rgba(0,0,0,0.06)", border:"1px solid #dde3ef" },
  cardTitle:   { fontSize:"15px", fontWeight:"700", color:"#1a237e", marginBottom:"18px", paddingBottom:"10px", borderBottom:"2px solid #eef3fb" },
  searchRow:   { display:"flex", gap:"10px", marginBottom:"12px" },
  searchInput: { flex:1, padding:"10px 14px", border:"1px solid #dde3ef", borderRadius:"8px", fontSize:"13px", fontFamily:"monospace" },
  searchBtn:   { background:"#1565c0", color:"#fff", border:"none", padding:"10px 20px", borderRadius:"8px", fontSize:"13px", fontWeight:"700", cursor:"pointer" },
  patientBox:  { background:"#f8faff", borderRadius:"8px", padding:"16px", marginTop:"12px" },
  patientRow:  { display:"grid", gridTemplateColumns:"repeat(3, 1fr)", gap:"12px" },
  infoItem:    { display:"flex", flexDirection:"column", gap:"3px" },
  infoLbl:     { fontSize:"11px", color:"#7a8aa8", fontWeight:"600" },
  infoVal:     { fontSize:"13px", color:"#1a237e", fontWeight:"600" },
  policyBox:   { background:"#eef3fb", borderRadius:"8px", padding:"14px", marginTop:"12px" },
  policyTitle: { fontSize:"12px", fontWeight:"800", color:"#1565c0", marginBottom:"10px", letterSpacing:"0.5px" },
  formGrid:    { display:"grid", gridTemplateColumns:"repeat(2, 1fr)", gap:"16px", marginBottom:"16px" },
  fGroup:      { display:"flex", flexDirection:"column", gap:"6px" },
  fLabel:      { fontSize:"12px", fontWeight:"700", color:"#3a4a6b" },
  fInput:      { padding:"10px 12px", border:"1px solid #dde3ef", borderRadius:"7px", fontSize:"13px", fontFamily:"Arial, sans-serif" },
  previewBox:  { background:"#f4f7fc", border:"1px solid #dde3ef", borderRadius:"8px", padding:"16px", marginBottom:"18px" },
  previewTitle:{ fontSize:"12px", fontWeight:"800", color:"#1a237e", marginBottom:"12px", letterSpacing:"0.5px" },
  previewRow:  { display:"flex", justifyContent:"space-between", padding:"6px 0", borderBottom:"1px solid #eef3fb" },
  previewLbl:  { fontSize:"13px", color:"#5a6a88" },
  previewVal:  { fontSize:"13px", fontWeight:"600", color:"#1a237e", fontFamily:"monospace" },
  previewNote: { fontSize:"11px", color:"#9aabb8", marginTop:"10px", fontStyle:"italic" },
  btnPrimary:  { width:"100%", background:"#1565c0", color:"#fff", border:"none", padding:"12px", borderRadius:"8px", fontSize:"14px", fontWeight:"700", cursor:"pointer" },
  btnGhost:    { width:"100%", background:"#fff", color:"#1565c0", border:"2px solid #1565c0", padding:"11px", borderRadius:"8px", fontSize:"14px", fontWeight:"700", cursor:"pointer", marginTop:"10px" },
  alertRed:    { background:"#ffebee", color:"#c62828", border:"1px solid #ef9a9a", borderRadius:"8px", padding:"12px 16px", marginBottom:"14px", fontSize:"13px" },
  successCard: { background:"#fff", borderRadius:"12px", padding:"36px", textAlign:"center", boxShadow:"0 1px 8px rgba(0,0,0,0.06)", border:"1px solid #dde3ef" },
  successIcon: { width:"56px", height:"56px", background:"#e8f5e9", borderRadius:"50%", display:"flex", alignItems:"center", justifyContent:"center", fontSize:"26px", color:"#2e7d32", margin:"0 auto 16px", fontWeight:"900" },
  successTitle:{ fontSize:"20px", fontWeight:"700", color:"#0d1b35", marginBottom:"20px" },
  refBox:      { background:"#eef3fb", border:"2px solid #1565c0", borderRadius:"10px", padding:"16px 24px", display:"inline-block", marginBottom:"16px" },
  refLabel:    { fontSize:"11px", color:"#7a8aa8", fontWeight:"700", letterSpacing:"1px", marginBottom:"6px" },
  refId:       { fontSize:"28px", fontWeight:"900", color:"#1565c0", fontFamily:"monospace", letterSpacing:"2px" },
  successNote: { fontSize:"13px", color:"#5a6a88", maxWidth:"420px", margin:"0 auto 24px", lineHeight:"1.6" },
  successBtns: { display:"flex", gap:"12px", justifyContent:"center" },
};
