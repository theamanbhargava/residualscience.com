// Study 03: Topical rhEGF Gel & EGFR Exon 20 Insertion Tumors
// Zero-dependency PK/PD + Gaddum interactive simulator, summary.json hydration,
// filterable tables, mobile drawer, and figure lightbox.
(function () {
  "use strict";

  const DEFAULT_CONSTANTS = {
    mw_da: 6216.0,
    pg_per_ml_to_pM: 1000.0 / 6216.0,
    ppp_baseline_pg_ml: 5.0,
    ppp_baseline_pM: 5.0 * (1000.0 / 6216.0),
    serum_artifact_range_pg_ml: [400, 1000],
    cl_normal_L_h: 25.0,
    cl_gfr_floor_L_h: 7.0,
    vd_L: 5.0,
    t_abs_h: 0.5,
    ami_tumor_nM: 200.0,
    ami_skin_nM: 400.0,
    ami_cns_nM: 5.0,
    ami_kd_egfr_nM: 1.43,
    ami_kd_met_nM: 0.04,
    ami_avidity_factor: 10.0,
    kl_oligomer_pM: 10.0,
    kl_high_pM: 150.0,
    kl_low_pM: 1500.0,
    ginsburg_threshold_pg_ml: 8250.0,
  };

  // Embedded verified fallback data (matches results/summary.json contract so the page
  // renders cleanly immediately and offline, then hydrates smoothly from ./results/summary.json).
  const FALLBACK_DATA = {
    constants: DEFAULT_CONSTANTS,
    formulations: [
      {
        name: "Easyef Dermal Solution (0.005% w/v)",
        region: "Korea (MFDS), Indonesia (BPOM), ASEAN",
        conc_ug_g: 50,
        molarity_nM: 8044,
        daily_dose_ug: "25–100 µg/d",
        indication: "Diabetic foot ulcers (Wagner Gr 2); studied in oral mucositis",
        malignancy_warning: "Contraindicated in known malignancies (BPOM SmPC; MFDS site/active caution)",
      },
      {
        name: "Easyef Saesal Ointment (0.0001% / 1 ppm)",
        region: "Korea (MFDS)",
        conc_ug_g: 1,
        molarity_nM: 161,
        daily_dose_ug: "0.5–2 µg/d",
        indication: "Minor skin wounds and superficial re-epithelialization",
        malignancy_warning: "Avoid over malignant or suspicious skin lesions",
      },
      {
        name: "Investigational EGFRI-Rash Ointment (1 / 20 ppm)",
        region: "Korea (Daewoong; Phase II/III trials)",
        conc_ug_g: "1 / 20",
        molarity_nM: "161 / 3,218",
        daily_dose_ug: "1–80 µg/d",
        indication: "Investigational for EGFRi skin toxicities (not FDA/EMA approved)",
        malignancy_warning: "Not licensed; oncologic tumor-safety endpoints never assessed",
      },
      {
        name: "Regen-D 60 Gel (0.006% w/w)",
        region: "India (CDSCO; Bharat Biotech)",
        conc_ug_g: 60,
        molarity_nM: 9653,
        daily_dose_ug: "60–240 µg/d",
        indication: "1st/2nd-degree burns and skin-graft donor sites",
        malignancy_warning: "Contraindicated in immunocompromised/immune-modulated hosts; avoided on malignant wounds",
      },
      {
        name: "Regen-D 150 Gel (0.015% w/w)",
        region: "India (CDSCO; Bharat Biotech)",
        conc_ug_g: 150,
        molarity_nM: 24131,
        daily_dose_ug: "75–600 µg/d",
        indication: "Diabetic foot ulcers, bedsores, chronic venous/leg ulcers",
        malignancy_warning: "Contraindicated in immunocompromised/immune-modulated hosts; avoided on malignant wounds",
      },
      {
        name: "YiFu Hydrogel (5,000 IU/g ≈ 0.001%)",
        region: "China (NMPA; Guilin Pavay Gene)",
        conc_ug_g: 10,
        molarity_nM: 1609,
        daily_dose_ug: "10–40 µg/d",
        indication: "Burns, donor sites, surgical and chronic wounds",
        malignancy_warning: "No formal malignancy bullet; avoided clinically on malignant ulcers",
      },
      {
        name: "GeneTime Spray (2,000 IU/mL ≈ 2–4 µg/mL)",
        region: "China (NMPA; Shenzhen Watsin)",
        conc_ug_g: "2–4",
        molarity_nM: "320–640",
        daily_dose_ug: "1–8 µg/d",
        indication: "Burns, trauma, chronic and mucosal wounds",
        malignancy_warning: "No formal malignancy bullet; avoided clinically on malignant ulcers",
      },
      {
        name: "Hebermin Cream (0.001% + 1% SSD)",
        region: "Cuba (CECMED; CIGB)",
        conc_ug_g: 10,
        molarity_nM: 1609,
        daily_dose_ug: "10–50 µg/d",
        indication: "Burns, ulcers, radiation and cytostatic extravasation injuries",
        malignancy_warning: "No formal malignancy bullet; avoided on malignant skin wounds",
      },
      {
        name: "Heberprot-P Intralesional Injection (Comparator)",
        region: "Cuba (CECMED), South Africa (SAHPRA), >20 nations",
        conc_ug_g: "25–75 µg/vial",
        molarity_nM: "805–2,413",
        daily_dose_ug: "25–75 µg 3×/wk",
        indication: "Direct needle infiltration into severe neuropathic/ischemic DFU base",
        malignancy_warning: "CONTRAINDICATED in personal history or suspicion of malignancies",
      },
      {
        name: "US (FDA) / EU (EMA) Prescription Topical rhEGF",
        region: "United States / European Union",
        conc_ug_g: "None",
        molarity_nM: "—",
        daily_dose_ug: "—",
        indication: "No FDA- or EMA-approved prescription topical rhEGF exists",
        malignancy_warning: "US/EU EGF topicals are unregulated cosmetics (~1–10 ppm) or compounded",
      },
    ],
    exposure_scenarios: [
      {
        id: "intact_skin",
        label: "1. Intact skin (preventive rash cream, 1–50 µg/g)",
        applied_ug_day: "2–200",
        f_range_pct: "<0.01",
        delta_css_pg_ml: "<0.04",
        peak_pg_ml: "<0.4",
        local_nM_range: "Surface depot only (<0.1 dermis)",
        distant_risk: "Negligible",
        local_tumor_risk: "Low if intact; High if micro-fissured",
      },
      {
        id: "focal_paronychia",
        label: "2. Focal paronychia / fissures / limited rash (0.1–2% BSA)",
        applied_ug_day: "1–100",
        f_range_pct: "0.01–1.0",
        delta_css_pg_ml: "0.02–1.7 (≤6 at CL=7)",
        peak_pg_ml: "0.2–36.6",
        local_nM_range: "16–8,000 nM",
        distant_risk: "Negligible (4–7 logs below Ami [EGF]50)",
        local_tumor_risk: "MAXIMAL / Contraindicated",
      },
      {
        id: "extensive_rash",
        label: "3. Extensive eroded rash / RT dermatitis (>5–10% BSA)",
        applied_ug_day: "80–200",
        f_range_pct: "0.1–5.0",
        delta_css_pg_ml: "0.3–17 (≤60 at CL=7)",
        peak_pg_ml: "34–366",
        local_nM_range: "300–8,000 nM",
        distant_risk: "Low (negligible on Ami; mild transient off-mAb)",
        local_tumor_risk: "MAXIMAL / Contraindicated",
      },
      {
        id: "large_ulcer",
        label: "4. Large open chronic ulcer / burn (Regen-D 150, 2 g BID)",
        applied_ug_day: "600",
        f_range_pct: "0.5–5.0 (10% stress)",
        delta_css_pg_ml: "5–50 (≤357 stress)",
        peak_pg_ml: "100–1,098 (2,196 stress)",
        local_nM_range: "2,400–24,000 nM",
        distant_risk: "Precaution (CNS brain met & off-mAb sensitivity)",
        local_tumor_risk: "MAXIMAL / Contraindicated",
      },
      {
        id: "mucosal_spray",
        label: "5. Oral / ocular mucosal spray or drops (Easyef 50 µg/mL)",
        applied_ug_day: "25–100",
        f_range_pct: "Very low",
        delta_css_pg_ml: "Serum unchanged (PPP unmeasured)",
        peak_pg_ml: "Washout <4 h",
        local_nM_range: "8–160 nM (tears/saliva)",
        distant_risk: "Negligible (endogenous saliva 1.7–2.7 ng/mL)",
        local_tumor_risk: "HIGH RISK over oral/mucosal tumor",
      },
      {
        id: "heberprot_intralesional",
        label: "6. Comparator: Intralesional injection (Heberprot-P 25–75 µg)",
        applied_ug_day: "25–75 (3×/wk)",
        f_range_pct: "4–15 (measured)",
        delta_css_pg_ml: "AUC 85–243 pg·h/mL",
        peak_pg_ml: "229–1,040 (measured)",
        local_nM_range: "805–2,413 nM (deep dermis)",
        distant_risk: "Measurable systemic exposure (alters CRP/IL-6)",
        local_tumor_risk: "MAXIMAL / Contraindicated",
      },
    ],
    ex20ins_subtypes: [
      {
        subclass: "1. αC-Helix Insertions (Classical-like)",
        prevalence: "~3–8%",
        variants: "A763_Y764insFQEA (≈ D761_E762insEAFQ)",
        mechanism: "Inserts ~1 turn inside αC-helix, shifting register N-terminally; stabilizes asymmetric receiver–activator dimer interface (L858R-like; Galdadas 2021).",
        egf_responsiveness: "Highest predicted incremental sensitivity to EGF-induced dimerization (semi-closed apo A-loop). High sensitivity to gefitinib, erlotinib, afatinib, osimertinib (Ki = 2.5 nM).",
      },
      {
        subclass: "2. Near-Loop αC–β4 Insertions (A767–P772)",
        prevalence: "~65–70%",
        variants: "V769_D770insASV, D770_N771insSVD, D770_N771insNPG, D770>GY, N771_P772insN",
        mechanism: "Rigid steric wedge locks αC-helix in active position (PDB 4LRM; kcat 27–38× WT, Zhao 2024). insNPG is dimerization-independent (Cho 2013), while insG/D770>GY/insN stay acceptor-dependent (Ruan & Kannan 2018).",
        egf_responsiveness: "insNPG stabilizes Bb2Bb_kin oligomers exposing ultra-high-affinity 10–100 pM EGF sites (Iyer 2024). Responsive to amivantamab, sunvozertinib, zipalertinib, furmonertinib.",
      },
      {
        subclass: "3. Far-Loop Insertions (H773–C775)",
        prevalence: "~25–30%",
        variants: "H773_V774insNPH, H773_V774insH, H773_V774insPH, H773_V774insAH",
        mechanism: "Distal αC–β4 loop insertions narrow the ATP cleft and heighten steric hindrance (Robichaux 2021); obligate HSP90 stabilization (Jorge 2018).",
        egf_responsiveness: "Retains intact WT ectodomain EGF binding + constitutive wedge activation (direct L704N/I941R mutagenesis unpublished). Steepest TKI resistance & narrowest WT/mut ratios; amivantamab active via Fc-trogocytosis/ADCC.",
      },
    ],
    therapies: [
      {
        name: "Amivantamab (EGFR × MET IgG1)",
        class: "Bispecific",
        mut_ic50_nM: "KD 1.43 nM (EGFR) / 0.04 nM (MET)",
        wt_ic50_nM: "1.43 nM (Domain III)",
        wt_mut_selectivity: "1.0× (ectodomain)",
        distant_egf_impact: "Inert (θ_EGF 0.06–0.07%)",
        local_egf_impact: "Overridden locally (θ_EGF 65–99.6%)",
        mechanism_note: "Direct Domain III competition (K443/K465/I467/S468) + FcγRIIIa trogocytosis/ADCC. Distant tumor ISF (100–400 nM) holds >99% occupancy; local µM gel overrides even 10× MET avidity; CNS floor (~5 nM) sensitive only to large-ulcer peaks.",
      },
      {
        name: "Sunvozertinib (DZD9008)",
        class: "WT-Sparing",
        mut_ic50_nM: "6–40 nM (Ba/F3 pEGFR)",
        wt_ic50_nM: "52–58 nM",
        wt_mut_selectivity: "1.4–9.6× (2.5–3.1× ASV/SVD/NPH)",
        distant_egf_impact: "Inert (<0.3 pM)",
        local_egf_impact: "Moderate local WT/HER3 bypass",
        mechanism_note: "FDA accelerated approval (July 2025). Irreversible Cys797 adduct on mutant ex20ins cannot be displaced by EGF; narrow-to-moderate WT window permits partial WT EGFR/ERBB2/HER3 signaling under local µM gel.",
      },
      {
        name: "Zipalertinib (CLN-081 / TAS6417)",
        class: "WT-Sparing",
        mut_ic50_nM: "4.1–16 nM (biochem)",
        wt_ic50_nM: "368–676 nM (Ba/F3)",
        wt_mut_selectivity: "4.5–134× (6.4× ASV, 17.4× SVD)",
        distant_egf_impact: "Inert (<0.3 pM)",
        local_egf_impact: "High local WT-EGFR / HER3 bypass",
        mechanism_note: "Irreversible mutant Cys797 blockade is EGF-insensitive, but wide WT-sparing window leaves co-expressed WT EGFR and FOXO-upregulated HER3 activatable by local µM EGF at a cutaneous lesion (Nukaga 2017 / Yonesaka 2022).",
      },
      {
        name: "Furmonertinib / Firmonertinib",
        class: "WT-Sparing",
        mut_ic50_nM: "11–48 nM (Ba/F3 median)",
        wt_ic50_nM: "High (WT-sparing)",
        wt_mut_selectivity: "High (low clinical rash)",
        distant_egf_impact: "Inert (<0.3 pM)",
        local_egf_impact: "High local WT-EGFR / HER3 bypass",
        mechanism_note: "Phase III FURVENT. Same WT-sparing paradox: covalent Cys797 blockade on mutant kinase resists EGF, while spared WT EGFR + HER3 remain responsive to µM local tissue EGF.",
      },
      {
        name: "Osimertinib (80–160 mg)",
        class: "WT-Sparing",
        mut_ic50_nM: "24 nM (insFQEA) / 134 nM (ASV)",
        wt_ic50_nM: "516 nM (Ba/F3)",
        wt_mut_selectivity: "3.9–21.5× (WT-sparing)",
        distant_egf_impact: "Inert (<0.3 pM)",
        local_egf_impact: "Proven WT/Src–AKT & HER3 bypass",
        mechanism_note: "Active in αC-helix insFQEA; modest in loop ex20ins. Proven WT EGFR amplification + EGF activates Src–AKT resistance (Nukaga 2017) alongside FOXO-driven HER3 upregulation (Yonesaka 2022).",
      },
      {
        name: "Mobocertinib (TAK-788; withdrawn)",
        class: "Pan-ERBB",
        mut_ic50_nM: "1.3–1.7 nM (biochem); 11 nM ASV",
        wt_ic50_nM: "4.4 nM (biochem) / 34.5 nM A431",
        wt_mut_selectivity: "1.5–3× (narrow)",
        distant_egf_impact: "Inert (<0.3 pM)",
        local_egf_impact: "Low–moderate (partial WT coverage)",
        mechanism_note: "Withdrawn 2023–24 after EXCLAIM-2. Irreversible Cys797 binding resists EGF on mutant; narrower WT margin reduces local WT-bypass headroom relative to highly WT-sparing TKIs.",
      },
      {
        name: "Afatinib (2nd-gen pan-ERBB)",
        class: "Pan-ERBB",
        mut_ic50_nM: "<0.1 nM (insFQEA) / 77 nM (ASV)",
        wt_ic50_nM: "2.6 nM (biochem) / 30 nM Ba/F3",
        wt_mut_selectivity: "≤1× (blocks WT & ERBB2)",
        distant_egf_impact: "Inert",
        local_egf_impact: "Blocks WT/ERBB2 bypass where present",
        mechanism_note: "Irreversibly blocks both WT EGFR and ERBB2, suppressing local EGF-driven WT/ERBB2 heterodimer bypass where drug reaches target (clinically limited in loop ex20ins by WT toxicity).",
      },
      {
        name: "Poziotinib (not FDA-approved)",
        class: "Pan-ERBB",
        mut_ic50_nM: "0.3–0.9 nM (biochem)",
        wt_ic50_nM: "0.3 nM (biochem)",
        wt_mut_selectivity: "≤1× (equipotent WT)",
        distant_egf_impact: "Inert",
        local_egf_impact: "Blocks WT/ERBB2 bypass where present",
        mechanism_note: "Pan-ERBB covalent Cys797 inhibitor; EGF cannot overcome covalent adduction on mutant or WT EGFR/ERBB2, though clinical dosing is limited by severe WT skin/GI toxicity.",
      },
      {
        name: "Reversible (Erlotinib) & 4th-Gen Allosterics (EAI045 / JBJ-09-063)",
        class: "Comparator",
        mut_ic50_nM: "insFQEA <152 nM / JBJ 20–192 nM",
        wt_ic50_nM: "638 nM / JBJ 1.5 nM",
        wt_mut_selectivity: "Variable",
        distant_egf_impact: "Minimal (<0.3 pM)",
        local_egf_impact: "Direct antagonism (allosterics abolished)",
        mechanism_note: "High EGF rescues pPI3K/pAKT against reversible 1st-gen TKIs (Kim 2020), and EGF-induced dimerization directly abolishes 4th-gen allosteric pocket binding by forcing αC-helix-in (Jia 2016; To 2022).",
      },
    ],
    clinical_trials: [
      {
        study: "Kim YS et al. 2020 (Oncologist)",
        pmid_or_id: "PMID 31492766 / NCT02284139",
        category: "EGFRi",
        n: 90,
        indication: "EGFRi Gr ≥2 ERSEs (43 CRC, 28 NSCLC [erlotinib/afatinib], 9 PC)",
        egf_regimen: "Placebo vs 1 ppm vs 20 ppm rhEGF ointment BID × ≤8 wk",
        followup_weeks: "8",
        egfr_ex20ins_included: false,
        ppp_egf_measured: false,
        pfs_os_measured: false,
        key_outcome: "RR 44.4% vs 61.5% vs 77.8% (trend p=0.012); Skindex-16 improved (p=0.008). Local AEs: pyogenic granuloma (1 ppm), periungual overgrowth (20 ppm).",
        audit_note: "0 amivantamab/osimertinib/ex20ins; authors explicitly noted basic research still needed to rule out systemic EGFRi interference.",
      },
      {
        study: "Hwang IG et al. 2016 (Support Care Cancer)",
        pmid_or_id: "PMID 26041481 / NCT01593995",
        category: "EGFRi",
        n: 52,
        indication: "NSCLC + pancreatic cancer on erlotinib Gr ≥2 rash",
        egf_regimen: "1 ppm rhEGF ointment (Easyef) BID × 4–8 wk (single-arm)",
        followup_weeks: "4–8",
        egfr_ex20ins_included: false,
        ppp_egf_measured: false,
        pfs_os_measured: false,
        key_outcome: "ITT skin RR 69.2% (36/52); CTCAE rash 2.02→1.13 (p<0.001). 37% discontinued for cancer progression.",
        audit_note: "No control arm; 37% progression rate uninterpretable without comparator; zero serum/PPP EGF or PFS/OS.",
      },
      {
        study: "Shin JU 2012 + Kim JM 2020 (Dermatology / Cancers)",
        pmid_or_id: "PMID 23006507 / 33113881",
        category: "EGFRi",
        n: 3,
        indication: "EGFRi acneiform rash case series + pre/post skin biopsies",
        egf_regimen: "Topical rhEGF ointment + 3D skin/HaCaT mechanistic assays",
        followup_weeks: "2–4",
        egfr_ex20ins_included: false,
        ppp_egf_measured: false,
        pfs_os_measured: false,
        key_outcome: "3/3 improved; proved local epidermal rescue (Ki-67, EGFR, filaggrin, hBD-2/3 restored; IL-17/TNF-α lowered) despite systemic EGFRi.",
        audit_note: "Direct human biopsy proof that topical rhEGF locally overrides systemic anti-EGFR blockade; N=3, no tumor endpoints.",
      },
      {
        study: "NCT03047863 & NCT03051880 (Unpublished)",
        pmid_or_id: "NCT03047863 / NCT03051880",
        category: "EGFRi",
        n: 60,
        indication: "Split-face / split-hand EGFRi rash & paronychia (est. N=20 + N=40)",
        egf_regimen: "Repair Control EGF cream vs vehicle × 4–8 wk",
        followup_weeks: "4–8",
        egfr_ex20ins_included: false,
        ppp_egf_measured: false,
        pfs_os_measured: false,
        key_outcome: "Status UNKNOWN; no peer-reviewed results posted.",
        audit_note: "No serum/PPP EGF or oncology survival endpoints registered.",
      },
      {
        study: "Kang HC et al. 2014 (Radiat Oncol J)",
        pmid_or_id: "PMID 25324987",
        category: "RT",
        n: 1172,
        indication: "Radiation dermatitis (RT ≥50 Gy; breast, HNSCC, pelvic)",
        egf_regimen: "0.005% (50 µg/g) rhEGF cream (Easydew CR) BID during RT",
        followup_weeks: "8",
        egfr_ex20ins_included: false,
        ppp_egf_measured: false,
        pfs_os_measured: false,
        key_outcome: "Gr 3–4 RT dermatitis 6.4%; cream-related AEs 4.72% (mostly mild erythema).",
        audit_note: "Uncontrolled observational cohort; 8-wk window explicitly flagged as limitation; safety assumed from low mass applied.",
      },
      {
        study: "Kong M & Hong SE 2013 (APJCP)",
        pmid_or_id: "PMID 24083759",
        category: "RT",
        n: 40,
        indication: "Postoperative breast cancer radiotherapy dermatitis (20 vs 20)",
        egf_regimen: "Topical rhEGF cream vs supportive care during RT",
        followup_weeks: "6 post-RT",
        egfr_ex20ins_included: false,
        ppp_egf_measured: false,
        pfs_os_measured: false,
        key_outcome: "Max Gr 3 dermatitis 15% vs 40% (univariate p=0.068, multivariate p=0.035).",
        audit_note: "Underpowered (N=40) and too short; MASCC 2023 excluded rhEGF from consensus recommendations.",
      },
      {
        study: "Liu S et al. 2022 (BMC Cancer)",
        pmid_or_id: "PMID 36335306",
        category: "RT",
        n: 193,
        indication: "Rectal/anal cancer pelvic IMRT (midline-split self-controlled)",
        egf_regimen: "2,000 IU rhEGF spray BID vs saline on half-pelvis during RT",
        followup_weeks: "End of RT",
        egfr_ex20ins_included: false,
        ppp_egf_measured: false,
        pfs_os_measured: false,
        key_outcome: "No grade difference (94.7% unchanged); smaller dermatitis area (p=0.0007).",
        audit_note: "Zero post-discharge follow-up; authors noted theoretical EGF-induced EGFR internalization/radioresistance over irradiated tumor.",
      },
      {
        study: "Lee J et al. 2016 (Int Wound J)",
        pmid_or_id: "PMID 24947011",
        category: "RT",
        n: 7,
        indication: "HNSCC neck/supraclavicular wet desquamation",
        egf_regimen: "Daily rhEGF spray + foam dressing after debridement",
        followup_weeks: "2",
        egfr_ex20ins_included: false,
        ppp_egf_measured: false,
        pfs_os_measured: false,
        key_outcome: "7/7 healed within 14 days (median 8 days).",
        audit_note: "Uncontrolled case series (N=7); no locoregional recurrence or OS.",
      },
      {
        study: "Wu HG et al. 2009 (Cancer)",
        pmid_or_id: "PMID 19514089",
        category: "OM",
        n: 113,
        indication: "HNSCC RT ± chemo oral mucositis (Phase II double-blind RCT)",
        egf_regimen: "Oral spray placebo vs 10 / 50 / 100 µg/mL rhEGF BID",
        followup_weeks: "4–5",
        egfr_ex20ins_included: false,
        ppp_egf_measured: false,
        pfs_os_measured: false,
        key_outcome: "50 µg/mL reduced severe mucositis (64% vs 37%, p=0.0246).",
        audit_note: "No published Phase III, no serum/PPP EGF, no locoregional control despite spraying directly near EGFR+ HNSCC beds.",
      },
      {
        study: "Kim JW et al. 2017 (PLoS One)",
        pmid_or_id: "PMID 28045958 / NCT00845819",
        category: "OM",
        n: 138,
        indication: "Hematologic HSCT oral mucositis (92.6% myeloma/lymphoma)",
        egf_regimen: "50 µg/mL rhEGF oral spray BID (6 sprays, swallowed) vs placebo",
        followup_weeks: "Hospital stay",
        egfr_ex20ins_included: false,
        ppp_egf_measured: false,
        pfs_os_measured: false,
        key_outcome: "Negative primary endpoint: Gr ≥2 OM 56.7% vs 53.6% (p=0.717). MASCC/ISOO 2020: No Guideline Possible.",
        audit_note: "EGFR-negative hematologic malignancies cannot inform EGFR-mutant solid-tumor safety; no relapse/OS.",
      },
      {
        study: "Benchmark: Slade HB et al. 2025 (US VA Regranex 11-yr Cohorts)",
        pmid_or_id: "PMID 41220237 / PMC12605788",
        category: "Benchmark",
        n: "6,429 / 477",
        indication: "Topical 0.01% rhPDGF-BB (becaplermin) DFU — without & WITH baseline cancer",
        egf_regimen: "Propensity-matched VA cohorts (1–≥3 tubes) vs matched DFU controls",
        followup_weeks: "572 (11 yr)",
        egfr_ex20ins_included: false,
        ppp_egf_measured: false,
        pfs_os_measured: true,
        key_outcome: "Cancer mortality HR 0.9 (0.8–1.2) without baseline cancer; HR 0.9 (0.7–1.2) WITH known pre-existing cancer (≥3 tubes HR 0.9).",
        audit_note: "Led FDA to remove Boxed Warning (Nov–Dec 2018) while RETAINING contraindication at neoplasm at application site. PDGF-BB precedent, not direct rhEGF ex20ins proof.",
      },
    ],
  };

  let CONSTANTS = Object.assign({}, DEFAULT_CONSTANTS);
  let DATA = Object.assign({}, FALLBACK_DATA);

  const BARRIERS = {
    intact: {
      F: 0.00005,
      fLabel: "F = 0.005%",
      localAtten: 10000,
      isDirectTumor: false,
      note: "Intact stratum corneum blocks >500 Da hydrophilic proteins (6,216 Da rhEGF >12× cutoff); ex vivo human skin permeation undetectable.",
    },
    focal: {
      F: 0.003,
      fLabel: "F = 0.3%",
      localAtten: 10,
      isDirectTumor: false,
      note: "Thinned stratum corneum with focal breaches (0.1–2% BSA); local keratinocyte EGFR endocytosis + wound proteases trap >99% locally.",
    },
    eroded: {
      F: 0.02,
      fLabel: "F = 2.0%",
      localAtten: 5,
      isDirectTumor: false,
      note: "Widespread eroded rash or radiation dermatitis (>5–10% BSA); high local dermal concentration with measurable protease/EGFR clearance.",
    },
    ulcer: {
      F: 0.05,
      fLabel: "F = 5.0%",
      localAtten: 3,
      isDirectTumor: false,
      note: "Large open chronic ulcer/burn (no stratum corneum); bounded below human intralesional Heberprot-P (F ≈ 4–15%) by wound-fluid MMP-9/elastase.",
    },
    local_tumor: {
      F: 0.01,
      fLabel: "Local 10×-atten. depot",
      localAtten: 10,
      isDirectTumor: true,
      note: "Gel applied directly over a cutaneous metastasis, dermal lymphangitic invasion, or mucosal tumor lesion — exposing tumor cells directly to µM interstitial [EGF].",
    },
  };

  const COMPARTMENTS = {
    distant_ami: {
      label: "Distant tumor on Amivantamab (200 nM)",
      amiNm: 200,
      avidity: 1,
      isLocalComp: false,
      shortName: "Distant Tumor (Ami 200 nM)",
    },
    distant_met: {
      label: "Distant MET+ tumor on Amivantamab (10× avidity)",
      amiNm: 200,
      avidity: 10,
      isLocalComp: false,
      shortName: "Distant MET+ Tumor (10× Avidity)",
    },
    cns_ami: {
      label: "CNS brain met on Amivantamab (5 nM)",
      amiNm: 5,
      avidity: 1,
      isLocalComp: false,
      shortName: "CNS Brain Met (Ami 5 nM)",
    },
    distant_off: {
      label: "Distant tumor off-mAb / WT-sparing TKI (0 nM mAb)",
      amiNm: 0,
      avidity: 1,
      isLocalComp: false,
      shortName: "Distant Tumor (Off-mAb / TKI)",
    },
    local_ami: {
      label: "Local skin / cutaneous met under gel (400 nM Ami)",
      amiNm: 400,
      avidity: 1,
      isLocalComp: true,
      shortName: "Local Skin / Cutaneous Met (400 nM Ami)",
    },
  };

  const PRESETS = {
    focal_ami: {
      formulation: "50",
      mass: "2.0",
      barrier: "focal",
      compartment: "distant_ami",
      clearance: "25",
      affinity: "10",
    },
    ulcer_cns: {
      formulation: "150",
      mass: "4.0",
      barrier: "ulcer",
      compartment: "cns_ami",
      clearance: "7",
      affinity: "10",
    },
    ulcer_off: {
      formulation: "150",
      mass: "4.0",
      barrier: "ulcer",
      compartment: "distant_off",
      clearance: "25",
      affinity: "10",
    },
    local_met: {
      formulation: "50",
      mass: "2.0",
      barrier: "local_tumor",
      compartment: "local_ami",
      clearance: "25",
      affinity: "10",
    },
  };

  function esc(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtRange(val, suffix) {
    const suf = suffix ? " " + suffix : "";
    if (Array.isArray(val)) {
      return val.map((v) => (typeof v === "number" ? fmtCompact(v) : String(v))).join("–") + suf;
    }
    if (typeof val === "number") return fmtCompact(val) + suf;
    return String(val == null ? "—" : val) + (suffix && !String(val).includes(suffix) ? suf : "");
  }

  function fmtCompact(n) {
    if (!Number.isFinite(n)) return "—";
    if (n === 0) return "0";
    const abs = Math.abs(n);
    if (abs >= 1e6) return (n / 1e6).toFixed(2) + "M";
    if (abs >= 1000) return Math.round(n).toLocaleString("en-US");
    if (abs >= 100) return n.toFixed(0);
    if (abs >= 10) return n.toFixed(1);
    if (abs >= 1) return n.toFixed(2);
    if (abs >= 0.01) return n.toFixed(3);
    if (abs >= 0.001) return n.toFixed(4);
    return n.toExponential(1);
  }

  function fmtPct(p) {
    if (!Number.isFinite(p)) return "—";
    if (p >= 99.95) return "99.9%+";
    if (p >= 10) return p.toFixed(1) + "%";
    if (p >= 0.1) return p.toFixed(2) + "%";
    if (p >= 0.005) return p.toFixed(2) + "%";
    return "<0.01%";
  }

  function fmtRatio(targetVal, refVal, refLabel) {
    if (!Number.isFinite(targetVal) || !Number.isFinite(refVal) || refVal <= 0) return "—";
    if (targetVal <= 0) return "∞ below " + refLabel;
    if (targetVal >= refVal) {
      const r = targetVal / refVal;
      return (r >= 100 ? Math.round(r).toLocaleString("en-US") : r.toFixed(1)) + "× ABOVE " + refLabel;
    }
    const inv = refVal / targetVal;
    const str = inv >= 1e6 ? inv.toExponential(1) : inv >= 100 ? Math.round(inv).toLocaleString("en-US") : inv.toFixed(1);
    return str + "× below " + refLabel;
  }

  function gaddumOccupancy(egfNm, klNm, amiNm, kaEffNm) {
    const lTerm = egfNm / klNm;
    const aTerm = amiNm > 0 ? amiNm / kaEffNm : 0;
    return lTerm / (1.0 + lTerm + aTerm);
  }

  function riskTagHtml(text) {
    const s = String(text || "—");
    const lo = s.toLowerCase();
    let cls = "s3-tag";
    if (lo.includes("maximal") || lo.includes("contraindicated") || lo.includes("high risk") || lo.includes("overridden") || lo.includes("antagonism") || lo.includes("bypass")) {
      cls = "s3-tag s3-tag-high";
    } else if (lo.includes("precaution") || lo.includes("moderate") || lo.includes("measurable") || lo.includes("low–mod") || lo.includes("low (")) {
      cls = "s3-tag s3-tag-mod";
    } else if (lo.includes("negligible") || lo.includes("inert") || lo.includes("minimal") || lo.includes("blocks wt")) {
      cls = "s3-tag s3-tag-low";
    }
    return '<span class="' + cls + '">' + esc(s) + "</span>";
  }

  /* ========================================================================
     1. Mobile Navigation Drawer & Figure Lightbox (matches Study 02)
     ======================================================================== */
  function initMobileMenu() {
    const toggle = document.getElementById("menu-toggle");
    const drawer = document.getElementById("mobile-drawer");
    if (!toggle || !drawer) return;

    function setOpen(open) {
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      drawer.classList.toggle("open", open);
      drawer.hidden = !open;
    }

    toggle.addEventListener("click", () => {
      setOpen(toggle.getAttribute("aria-expanded") !== "true");
    });
    drawer.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => setOpen(false));
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") setOpen(false);
    });
    document.addEventListener("click", (e) => {
      if (drawer.hidden) return;
      if (!drawer.contains(e.target) && !toggle.contains(e.target)) setOpen(false);
    });
    window.addEventListener("resize", () => {
      if (window.innerWidth > 1020 && !drawer.hidden) setOpen(false);
    });
  }

  function initLightbox() {
    const lb = document.getElementById("lightbox");
    const lbImg = document.getElementById("lightbox-img");
    const lbClose = document.getElementById("lightbox-close");
    if (!lb || !lbImg) return;

    function close() {
      lb.classList.remove("open");
      lbImg.src = "";
    }

    document.querySelectorAll("img[data-zoom]").forEach((img) => {
      img.addEventListener("click", () => {
        lbImg.src = img.src;
        lbImg.alt = img.alt;
        lb.classList.add("open");
      });
    });
    lb.addEventListener("click", close);
    if (lbClose) lbClose.addEventListener("click", close);
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") close();
    });
  }

  /* ========================================================================
     2. Interactive PK/PD & Gaddum Receptor-Occupancy Simulator
     ======================================================================== */
  function renderLogBar(opts) {
    const svg = document.getElementById("sim-log-svg");
    if (!svg) return;

    const minExp = -3;
    const maxExp = 8;
    const padL = 20;
    const padR = 20;
    const width = 600;
    const trackW = width - padL - padR;
    const axisY = 74;

    function xForPg(pg) {
      const clamped = Math.max(Math.pow(10, minExp), Math.min(Math.pow(10, maxExp), pg));
      const logV = Math.log10(clamped);
      return padL + ((logV - minExp) / (maxExp - minExp)) * trackW;
    }

    const xPpp = xForPg(CONSTANTS.ppp_baseline_pg_ml);
    const xSerumLo = xForPg(400);
    const xSerumHi = xForPg(1000);
    const xHeber = xForPg(1040);
    const xGins = xForPg(CONSTANTS.ginsburg_threshold_pg_ml);
    const xE50 = opts.targetAmiNm > 0 ? xForPg(opts.egf50PgMl) : null;
    const xActive = xForPg(Math.max(1e-3, opts.activePgMl));
    const xPeak = opts.showPeak ? xForPg(Math.max(1e-3, opts.peakTotalPgMl)) : null;
    const xLocal = xForPg(Math.max(1e-3, opts.localPgMl));

    let parts = [];

    // Decade gridlines & labels
    const ticks = [-3, -1, 1, 3, 5, 7, 8];
    const supMap = { "-3": "10⁻³", "-1": "10⁻¹", "1": "10¹", "3": "10³", "5": "10⁵", "7": "10⁷", "8": "10⁸" };
    ticks.forEach((exp) => {
      const x = padL + ((exp - minExp) / (maxExp - minExp)) * trackW;
      parts.push(`<line x1="${x.toFixed(1)}" y1="${axisY - 8}" x2="${x.toFixed(1)}" y2="${axisY + 8}" stroke="#cfccc2" stroke-width="1"/>`);
      parts.push(`<text x="${x.toFixed(1)}" y="${axisY + 23}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="9.5" fill="#75746d">${supMap[String(exp)]}</text>`);
    });
    parts.push(`<text x="${width - padR}" y="${axisY + 37}" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="8.5" fill="#75746d">pg/mL (log₁₀ scale)</text>`);

    // Serum artifact band (400-1000 pg/mL)
    parts.push(`<rect x="${xSerumLo.toFixed(1)}" y="${axisY - 14}" width="${Math.max(4, xSerumHi - xSerumLo).toFixed(1)}" height="28" fill="#e5e3dc" opacity="0.72"/>`);
    parts.push(`<text x="${((xSerumLo + xSerumHi) / 2).toFixed(1)}" y="${axisY + 37}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="8.5" fill="#75746d">Serum noise</text>`);

    // Baseline axis line
    parts.push(`<line x1="${padL}" y1="${axisY}" x2="${width - padR}" y2="${axisY}" stroke="#161614" stroke-width="1.5"/>`);

    // Reference vertical hairlines
    // 1. PPP baseline
    parts.push(`<line x1="${xPpp.toFixed(1)}" y1="${axisY - 26}" x2="${xPpp.toFixed(1)}" y2="${axisY + 14}" stroke="#1d7a6c" stroke-width="1" stroke-dasharray="2,2"/>`);
    parts.push(`<text x="${xPpp.toFixed(1)}" y="${axisY - 31}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="8.5" fill="#1d7a6c">PPP 5</text>`);

    // 2. Heberprot-P intralesional peak
    parts.push(`<line x1="${xHeber.toFixed(1)}" y1="${axisY - 16}" x2="${xHeber.toFixed(1)}" y2="${axisY + 14}" stroke="#75746d" stroke-width="1" stroke-dasharray="2,2"/>`);
    parts.push(`<text x="${(xHeber - 4).toFixed(1)}" y="${axisY - 20}" text-anchor="end" font-family="JetBrains Mono, monospace" font-size="8.2" fill="#75746d">Heberprot 1k</text>`);

    // 3. Ginsburg threshold (8,250 pg/mL)
    parts.push(`<line x1="${xGins.toFixed(1)}" y1="${axisY - 40}" x2="${xGins.toFixed(1)}" y2="${axisY + 14}" stroke="#a86a12" stroke-width="1.2" stroke-dasharray="3,2"/>`);
    parts.push(`<text x="${xGins.toFixed(1)}" y="${axisY - 44}" text-anchor="middle" font-family="JetBrains Mono, monospace" font-size="8.5" font-weight="600" fill="#a86a12">Ginsburg 8.25k</text>`);

    // 4. Amivantamab break-even [EGF]50 (with non-overlap label placement)
    if (xE50 !== null) {
      const tooClose = Math.abs(xE50 - xGins) < 85 || Math.abs(xE50 - xHeber) < 85;
      const e50LabelY = tooClose ? axisY - 56 : axisY - 28;
      const e50Anchor = xE50 > width - 90 ? "end" : xE50 < 90 ? "start" : "middle";
      parts.push(`<line x1="${xE50.toFixed(1)}" y1="${e50LabelY + 4}" x2="${xE50.toFixed(1)}" y2="${axisY + 14}" stroke="#634fa6" stroke-width="1.2" stroke-dasharray="3,2"/>`);
      parts.push(`<text x="${xE50.toFixed(1)}" y="${e50LabelY}" text-anchor="${e50Anchor}" font-family="JetBrains Mono, monospace" font-size="8.5" font-weight="600" fill="#634fa6">Ami [EGF]₅₀ (${fmtCompact(opts.egf50PgMl)})</text>`);
    }

    // Connecting gradient-free gap bar between systemic and local depot
    if (!opts.isLocalTarget && xLocal > xActive + 8) {
      parts.push(`<line x1="${xActive.toFixed(1)}" y1="${axisY}" x2="${xLocal.toFixed(1)}" y2="${axisY}" stroke="#c8442b" stroke-width="2.5" opacity="0.45"/>`);
    }

    // Bateman transient peak hollow ring (distant compartments)
    if (xPeak !== null) {
      parts.push(`<circle cx="${xPeak.toFixed(1)}" cy="${axisY}" r="5.5" fill="#ffffff" stroke="#a86a12" stroke-width="2"/>`);
    }

    // Local site diamond (crimson)
    parts.push(`<polygon points="${xLocal.toFixed(1)},${axisY - 7} ${(xLocal + 6.5).toFixed(1)},${axisY} ${xLocal.toFixed(1)},${axisY + 7} ${(xLocal - 6.5).toFixed(1)},${axisY}" fill="#b8382a" stroke="#ffffff" stroke-width="1"/>`);

    // Active evaluated target dot (blue if distant, crimson ring if local)
    if (!opts.isLocalTarget) {
      parts.push(`<circle cx="${xActive.toFixed(1)}" cy="${axisY}" r="5.8" fill="#2f5ea8" stroke="#ffffff" stroke-width="1.3"/>`);
    } else {
      parts.push(`<circle cx="${xLocal.toFixed(1)}" cy="${axisY}" r="9.5" fill="none" stroke="#b8382a" stroke-width="1.6"/>`);
    }

    // Bottom inline legend tags
    const legY = 138;
    parts.push(`<circle cx="24" cy="${legY - 3}" r="4" fill="#2f5ea8"/>`);
    parts.push(`<text x="33" y="${legY}" font-family="JetBrains Mono, monospace" font-size="8.5" fill="#3b3a36">Systemic ΔC_ss</text>`);
    parts.push(`<circle cx="136" cy="${legY - 3}" r="4" fill="#ffffff" stroke="#a86a12" stroke-width="1.8"/>`);
    parts.push(`<text x="145" y="${legY}" font-family="JetBrains Mono, monospace" font-size="8.5" fill="#3b3a36">Bateman BID peak</text>`);
    parts.push(`<polygon points="268,${legY - 7} 273,${legY - 3} 268,${legY + 1} 263,${legY - 3}" fill="#b8382a"/>`);
    parts.push(`<text x="278" y="${legY}" font-family="JetBrains Mono, monospace" font-size="8.5" fill="#3b3a36">Local site under gel (${fmtCompact(opts.localNm)} nM)</text>`);

    svg.innerHTML = parts.join("");
  }

  function updateSimulator() {
    const elForm = document.getElementById("sim-formulation");
    const elMass = document.getElementById("sim-mass");
    const elBarrier = document.getElementById("sim-barrier");
    const elComp = document.getElementById("sim-compartment");
    const elCl = document.getElementById("sim-clearance");
    const elKl = document.getElementById("sim-affinity");
    if (!elForm || !elMass || !elBarrier || !elComp || !elCl || !elKl) return;

    const concUgG = parseFloat(elForm.value);
    const massGDay = parseFloat(elMass.value);
    const barrierKey = elBarrier.value;
    const compKey = elComp.value;
    const clLh = parseFloat(elCl.value);
    const klPm = parseFloat(elKl.value);

    const barrier = BARRIERS[barrierKey] || BARRIERS.focal;
    const comp = COMPARTMENTS[compKey] || COMPARTMENTS.distant_ami;

    const mw = CONSTANTS.mw_da;
    const pgToPm = 1000.0 / mw;
    const vdL = CONSTANTS.vd_L;
    const tAbsH = CONSTANTS.t_abs_h;
    const basePgMl = CONSTANTS.ppp_baseline_pg_ml;
    const basePm = basePgMl * pgToPm;
    const baseNm = basePm / 1000.0;

    // 1. Formulation & applied mass (µg/g ≈ µg/mL = 1e6 pg/mL; 50 µg/g / 6216 Da = 8,043.8 nM)
    const tubeNm = (concUgG * 1e6) / mw;
    const appliedUgDay = concUgG * massGDay;
    const absorbedUgDay = appliedUgDay * barrier.F;

    // 2. Systemic steady-state & Bateman transient peak (single BID dose = 0.5 * daily)
    const deltaCssPgMl = (absorbedUgDay * 1e6 / 24.0) / (clLh * 1000.0);
    const deltaCssPm = deltaCssPgMl * pgToPm;

    const ka = Math.LN2 / tAbsH;
    const ke = clLh / vdL;
    const tHalfMin = (Math.LN2 / ke) * 60.0;
    const c0PgMl = (0.5 * absorbedUgDay * 1e6) / (vdL * 1000.0);
    let peakPgMl = 0;
    if (Math.abs(ke - ka) < 1e-6) {
      peakPgMl = c0PgMl * Math.exp(-1);
    } else {
      const tmax = Math.log(ke / ka) / (ke - ka);
      peakPgMl = c0PgMl * (ka / (ke - ka)) * (Math.exp(-ka * tmax) - Math.exp(-ke * tmax));
    }
    const peakPm = peakPgMl * pgToPm;

    // 3. Local site interstitial [EGF]
    const localNm = tubeNm / barrier.localAtten;
    const localPgMl = localNm * mw;

    // 4. Target compartment resolution (local vs distant)
    const isLocalTarget = comp.isLocalComp || barrier.isDirectTumor;
    let targetAmiNm = comp.amiNm;
    let targetAvidity = comp.avidity;
    if (barrier.isDirectTumor && !comp.isLocalComp) {
      // Evaluating cutaneous/mucosal tumor directly under gel: skin ISF Ami = 400 nM (unless off-mAb = 0 nM)
      targetAmiNm = comp.amiNm === 0 ? 0 : CONSTANTS.ami_skin_nM;
      targetAvidity = comp.avidity;
    }
    const kaEffNm = CONSTANTS.ami_kd_egfr_nM / targetAvidity;
    const klNm = klPm / 1000.0;

    const thetaBase = gaddumOccupancy(baseNm, klNm, targetAmiNm, kaEffNm) * 100.0;

    let evalEgfNm, evalEgfPgMl, thetaEval, thetaPeak;
    if (isLocalTarget) {
      evalEgfNm = localNm + baseNm;
      evalEgfPgMl = localPgMl + basePgMl;
      thetaEval = gaddumOccupancy(evalEgfNm, klNm, targetAmiNm, kaEffNm) * 100.0;
      thetaPeak = thetaEval;
    } else {
      evalEgfNm = (basePm + deltaCssPm) / 1000.0;
      evalEgfPgMl = basePgMl + deltaCssPgMl;
      const peakTotalNm = (basePm + peakPm) / 1000.0;
      thetaEval = gaddumOccupancy(evalEgfNm, klNm, targetAmiNm, kaEffNm) * 100.0;
      thetaPeak = gaddumOccupancy(peakTotalNm, klNm, targetAmiNm, kaEffNm) * 100.0;
    }

    const deltaTheta = thetaEval - thetaBase;
    const deltaThetaPeak = thetaPeak - thetaBase;
    const egf50Nm = klNm * (1.0 + (targetAmiNm > 0 ? targetAmiNm / kaEffNm : 0));
    const egf50PgMl = egf50Nm * mw;

    // 5. Update inline control labels
    document.getElementById("sim-form-molarity").textContent = Math.round(tubeNm).toLocaleString("en-US") + " nM";
    document.getElementById("sim-mass-label").textContent = massGDay.toFixed(1) + " g/day (" + (massGDay / 2).toFixed(2) + " g BID)";
    document.getElementById("sim-f-label").textContent = barrier.fLabel;
    document.getElementById("sim-barrier-note").textContent = barrier.note;
    document.getElementById("sim-ami-label").textContent =
      targetAmiNm === 0
        ? "[Ami] = 0 nM (unblocked)"
        : "[Ami] = " + targetAmiNm + " nM" + (targetAvidity > 1 ? " (10× MET avidity)" : "");
    document.getElementById("sim-cl-label").innerHTML = clLh + " L/h (t<sub>1/2</sub> " + tHalfMin.toFixed(1) + " min)";
    document.getElementById("sim-kl-label").innerHTML = "K<sub>L</sub> = " + klPm.toLocaleString("en-US") + " pM";

    // 6. Update KPI cards
    document.getElementById("out-dose-ug").textContent = fmtCompact(appliedUgDay) + " µg/d";
    document.getElementById("out-dose-sub").textContent = "Absorbed: " + fmtCompact(absorbedUgDay) + " µg/d (" + (barrier.F * 100).toFixed(barrier.F < 0.001 ? 3 : 2) + "%)";

    const dcssEl = document.getElementById("out-dcss");
    dcssEl.textContent = fmtCompact(deltaCssPgMl) + " pg/mL";
    dcssEl.className = "s3-kpi-val " + (deltaCssPgMl >= 10 ? "amber" : "teal");
    document.getElementById("out-dcss-pm").textContent = fmtCompact(deltaCssPm) + " pM (base " + basePm.toFixed(2) + " pM)";

    const peakEl = document.getElementById("out-peak");
    peakEl.textContent = fmtCompact(peakPgMl) + " pg/mL";
    peakEl.className = "s3-kpi-val " + (peakPgMl >= 150 ? "amber" : "");
    document.getElementById("out-peak-pm").textContent = fmtCompact(peakPm) + " pM (single BID peak)";

    const localEl = document.getElementById("out-local-nm");
    localEl.textContent = barrierKey === "intact" ? "<" + fmtCompact(localNm) + " nM (dermis)" : fmtCompact(localNm) + " nM";
    localEl.className = "s3-kpi-val " + (barrierKey === "intact" ? "teal" : "crimson");
    const asymRatio = deltaCssPgMl > 0 ? localPgMl / deltaCssPgMl : 0;
    document.getElementById("out-local-ratio").textContent =
      barrierKey === "intact"
        ? "Surface tube: " + fmtCompact(tubeNm) + " nM (SC blocked)"
        : asymRatio >= 1e3
          ? asymRatio.toExponential(1) + "× systemic ΔCss"
          : fmtCompact(asymRatio) + "× systemic ΔCss";

    const thetaEl = document.getElementById("out-theta");
    thetaEl.textContent = fmtPct(thetaEval);
    thetaEl.className = "s3-kpi-val " + (thetaEval >= 25 ? "crimson" : thetaEval >= 10 || deltaThetaPeak >= 15 ? "amber" : "teal");
    document.getElementById("out-theta-delta").textContent = isLocalTarget
      ? "Base " + fmtPct(thetaBase) + " (Δθ +" + deltaTheta.toFixed(1) + " pp locally)"
      : "Base " + fmtPct(thetaBase) + " (Δθ +" + deltaTheta.toFixed(2) + " pp; peak " + fmtPct(thetaPeak) + ")";

    const ginsEl = document.getElementById("out-ginsburg");
    const comparePg = isLocalTarget ? localPgMl : deltaCssPgMl;
    ginsEl.textContent = fmtRatio(comparePg, CONSTANTS.ginsburg_threshold_pg_ml, "Ginsburg");
    ginsEl.className = "s3-kpi-val " + (comparePg >= CONSTANTS.ginsburg_threshold_pg_ml ? "crimson" : comparePg >= CONSTANTS.ginsburg_threshold_pg_ml / 50 ? "amber" : "teal");

    const breakEl = document.getElementById("out-breakeven");
    if (targetAmiNm > 0) {
      breakEl.textContent = "Ami [EGF]₅₀: " + fmtRatio(evalEgfNm, egf50Nm, fmtCompact(egf50Nm) + " nM");
    } else {
      breakEl.textContent = "Off-mAb: " + fmtCompact(evalEgfNm / klNm) + "× K_L (" + klPm + " pM)";
    }

    // 7. Plain-English regime verdict
    const vBox = document.getElementById("sim-verdict-box");
    const vTag = document.getElementById("sim-verdict-tag");
    const vMode = document.getElementById("sim-verdict-mode");
    const vText = document.getElementById("sim-verdict-text");

    if (isLocalTarget && barrierKey !== "intact") {
      vBox.className = "s3-verdict-box verdict-danger";
      vTag.textContent = "Regime: Contraindicated Local Tumor Exposure";
      vMode.textContent = "Evaluating local dermal/mucosal site (" + fmtCompact(localNm) + " nM)";
      vText.innerHTML =
        "Directly under the gel, local interstitial <code>[EGF]</code> reaches <strong>" +
        fmtCompact(localNm) +
        " nM</strong> (" +
        fmtCompact(localPgMl) +
        " pg/mL), driving <strong>" +
        fmtPct(thetaEval) +
        "</strong> EGFR occupancy (" +
        (targetAmiNm > 0
          ? "decisively outcompeting " + targetAmiNm + " nM amivantamab" + (targetAvidity > 1 ? " even with 10× MET avidity" : "")
          : "maximally activating unblocked EGFR / WT-sparing TKI bypass axes") +
        "). Direct application over cutaneous metastases, dermal invasion, or mucosal tumors is mechanistically hazardous and contraindicated.";
    } else if (isLocalTarget && barrierKey === "intact") {
      vBox.className = "s3-verdict-box verdict-caution";
      vTag.textContent = "Regime: Intact Barrier Over Local Site (Micro-Fissure Risk)";
      vMode.textContent = "Evaluating local skin compartment with intact stratum corneum";
      vText.innerHTML =
        "Intact stratum corneum blocks passive diffusion of 6,216 Da rhEGF, keeping viable dermal concentration low (" +
        fmtCompact(localNm) +
        " nM; <code>&theta;<sub>EGF</sub> = " +
        fmtPct(thetaEval) +
        "</code>). However, any EGFRi-induced stratum corneum thinning or micro-fissure immediately exposes local dermal cells to <strong>" +
        fmtCompact(tubeNm / 10) +
        "–" +
        fmtCompact(tubeNm) +
        " nM</strong>; do not apply over known cutaneous tumor sites.";
    } else if (deltaTheta >= 5 || deltaThetaPeak >= 15 || deltaCssPgMl >= 10 || peakPgMl >= 100) {
      vBox.className = "s3-verdict-box verdict-caution";
      vTag.textContent = "Regime: High Precaution — Non-Negligible Systemic Spillover";
      vMode.textContent = "Evaluating systemic plasma at " + comp.shortName;
      vText.innerHTML =
        "High-mass breached/ulcer absorption raises steady-state plasma <code>&Delta;C<sub>ss</sub></code> by <strong>" +
        fmtCompact(deltaCssPgMl) +
        " pg/mL</strong> (transient BID peak <strong>" +
        fmtCompact(peakPgMl) +
        " pg/mL</strong>), pushing target <code>&theta;<sub>EGF</sub></code> to <strong>" +
        fmtPct(thetaEval) +
        "</strong> (transiently <strong>" +
        fmtPct(thetaPeak) +
        "</strong> vs " +
        fmtPct(thetaBase) +
        " baseline). " +
        (compKey === "cns_ami"
          ? "CNS brain metastases combine low mAb penetration (~5 nM) with active BBB EGF transport—making them the highest-sensitivity distant compartment."
          : "Avoid chronic high-strength application over large open/ulcerated BSA, particularly off anti-EGFR mAb blockade.");
    } else {
      vBox.className = "s3-verdict-box";
      vTag.textContent = "Regime: Negligible Distant Spillover (Still Off-Guideline)";
      vMode.textContent = "Evaluating systemic plasma at " + comp.shortName;
      vText.innerHTML =
        "Systemic <code>&Delta;C<sub>ss</sub></code> (<strong>" +
        fmtCompact(deltaCssPgMl) +
        " pg/mL</strong> = " +
        fmtCompact(deltaCssPm) +
        " pM) sits <strong>" +
        fmtRatio(deltaCssPgMl, CONSTANTS.ginsburg_threshold_pg_ml, "Ginsburg") +
        "</strong> and shifts target <code>&theta;<sub>EGF</sub></code> by only <strong>+" +
        deltaTheta.toFixed(2) +
        " pp</strong> (from " +
        fmtPct(thetaBase) +
        " to " +
        fmtPct(thetaEval) +
        "; transient peak " +
        fmtPct(thetaPeak) +
        "). Although distant exposure is pharmacologically negligible here, zero oncology trials have validated PFS/OS safety—exhaust non-growth-factor standards first.";
    }

    // 8. Update SVG log-scale bar
    renderLogBar({
      activePgMl: isLocalTarget ? localPgMl : Math.max(1e-3, deltaCssPgMl),
      peakTotalPgMl: basePgMl + peakPgMl,
      localPgMl: localPgMl,
      localNm: localNm,
      egf50PgMl: egf50PgMl,
      targetAmiNm: targetAmiNm,
      isLocalTarget: isLocalTarget,
      showPeak: !isLocalTarget && peakPgMl > 0.001,
    });
  }

  function initSimulator() {
    const ids = ["sim-formulation", "sim-mass", "sim-barrier", "sim-compartment", "sim-clearance", "sim-affinity"];
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener(id === "sim-mass" ? "input" : "change", () => {
        document.querySelectorAll(".s3-preset-btn").forEach((b) => b.classList.remove("active"));
        updateSimulator();
      });
    });

    document.querySelectorAll(".s3-preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.getAttribute("data-preset");
        const p = PRESETS[key];
        if (!p) return;
        document.getElementById("sim-formulation").value = p.formulation;
        document.getElementById("sim-mass").value = p.mass;
        document.getElementById("sim-barrier").value = p.barrier;
        document.getElementById("sim-compartment").value = p.compartment;
        document.getElementById("sim-clearance").value = p.clearance;
        document.getElementById("sim-affinity").value = p.affinity;
        document.querySelectorAll(".s3-preset-btn").forEach((b) => b.classList.toggle("active", b === btn));
        updateSimulator();
      });
    });

    updateSimulator();
  }

  /* ========================================================================
     3. Structured Table Renderers (Hydrate from summary.json + Fallback)
     ======================================================================== */
  function renderFormulations() {
    const tbody = document.querySelector("#s3-formulations-table tbody");
    if (!tbody) return;
    const rows = Array.isArray(DATA.formulations) && DATA.formulations.length ? DATA.formulations : FALLBACK_DATA.formulations;
    tbody.innerHTML = rows
      .map((r) => {
        const isComp = String(r.name || "").toLowerCase().includes("heberprot") || String(r.name || "").toLowerCase().includes("fda");
        const concDisp = r.conc_ug_g === 0 ? "None" : fmtRange(r.conc_ug_g);
        const molDisp = r.molarity_nM === 0 ? "—" : fmtRange(r.molarity_nM, typeof r.molarity_nM === "number" ? "nM" : "");
        return (
          '<tr class="' + (isComp ? "s3-row-bench" : "") + '">' +
          "<td><strong>" + esc(r.name) + "</strong><br><span style=\"font-size:0.77rem;color:var(--muted);\">" + esc(r.region) + "</span></td>" +
          '<td class="num">' + esc(concDisp) + "</td>" +
          '<td class="num">' + esc(molDisp) + "</td>" +
          '<td class="num">' + esc(fmtRange(r.daily_dose_ug)) + "</td>" +
          "<td>" + esc(r.indication) + "</td>" +
          "<td>" + esc(r.malignancy_warning) + "</td>" +
          "</tr>"
        );
      })
      .join("");
  }

  function renderExposureScenarios() {
    const tbody = document.querySelector("#s3-scenarios-table tbody");
    if (!tbody) return;
    const rows = Array.isArray(DATA.exposure_scenarios) && DATA.exposure_scenarios.length ? DATA.exposure_scenarios : FALLBACK_DATA.exposure_scenarios;
    tbody.innerHTML = rows
      .map((r) => {
        const isComp = String(r.id || r.label || "").toLowerCase().includes("heberprot") || String(r.label || "").toLowerCase().includes("intralesional");
        const doseTxt = r.applied_ug_day_range ? String(r.applied_ug_day_range) : fmtRange(r.applied_ug_day);
        const cssBase = fmtRange(r.delta_css_pg_ml, typeof r.delta_css_pg_ml === "number" ? "pg/mL" : "");
        const cssGfr =
          typeof r.delta_css_gfr_pg_ml === "number" && r.delta_css_gfr_pg_ml !== r.delta_css_pg_ml
            ? " (" + fmtCompact(r.delta_css_gfr_pg_ml) + " at CL=7)"
            : "";
        const pkTxt = r.peak_pg_ml != null ? fmtRange(r.peak_pg_ml, typeof r.peak_pg_ml === "number" ? "pg/mL" : "") : "—";
        const fTxt = Array.isArray(r.f_range_pct)
          ? r.f_range_pct.map((v) => fmtCompact(v)).join("–") + "%"
          : fmtRange(r.f_range_pct, typeof r.f_range_pct === "number" ? "%" : "");
        const localTxt = Array.isArray(r.local_nM_range)
          ? r.local_nM_range.map((v) => fmtCompact(v)).join("–") + " nM"
          : fmtRange(r.local_nM_range);
        return (
          '<tr class="' + (isComp ? "s3-row-bench" : "") + '">' +
          "<td><strong>" + esc(r.label) + "</strong>" + (r.evidence_tag ? '<br><span style="font-size:0.75rem;color:var(--muted);">[' + esc(r.evidence_tag) + "]</span>" : "") + "</td>" +
          '<td class="num">' + esc(doseTxt) + "</td>" +
          '<td class="num">' + esc(fTxt) + "</td>" +
          '<td class="num">' + esc(cssBase + cssGfr) + "<br><span style=\"color:var(--muted);font-size:0.74rem;\">Peak: " + esc(pkTxt) + "</span></td>" +
          '<td class="num">' + esc(localTxt) + "</td>" +
          "<td>" + riskTagHtml(r.distant_risk) + "</td>" +
          "<td>" + riskTagHtml(r.local_tumor_risk) + "</td>" +
          "</tr>"
        );
      })
      .join("");
  }

  function renderSubtypes() {
    const tbody = document.querySelector("#s3-subtypes-table tbody");
    if (!tbody) return;
    const rows = Array.isArray(DATA.ex20ins_subtypes) && DATA.ex20ins_subtypes.length ? DATA.ex20ins_subtypes : FALLBACK_DATA.ex20ins_subtypes;
    tbody.innerHTML = rows
      .map((r) => {
        const title = r.subclass || r.name || r.class || "—";
        const prev = r.prevalence || r.share || "—";
        const rawVars = r.prototypes || r.variants || r.prototype_variants;
        const vars = Array.isArray(rawVars) ? rawVars.join(", ") : rawVars || "—";
        const mech = [r.mechanism, r.dimerization_dependence ? "Dimerization: " + r.dimerization_dependence : ""].filter(Boolean).join(" ");
        const egfTki = [r.egf_responsiveness, r.tki_profile].filter(Boolean).join(" ");
        return (
          "<tr>" +
          "<td><strong>" + esc(title) + "</strong></td>" +
          '<td class="num">' + esc(prev) + "</td>" +
          "<td><code>" + esc(vars) + "</code></td>" +
          "<td>" + esc(mech) + "</td>" +
          "<td>" + esc(egfTki) + "</td>" +
          "</tr>"
        );
      })
      .join("");
  }

  function classifyTherapyGroup(row) {
    const txt = (String(row.class || "") + " " + String(row.name || "")).toLowerCase();
    if (txt.includes("bispecific") || txt.includes("amivantamab") || txt.includes("antibody")) return "Bispecific";
    if (txt.includes("allosteric") || txt.includes("reversible") || txt.includes("erlotinib") || txt.includes("comparator")) return "Comparator";
    if (txt.includes("pan-erbb") || txt.includes("afatinib") || txt.includes("poziotinib") || txt.includes("mobocertinib")) return "Pan-ERBB";
    return "WT-Sparing";
  }

  function renderTherapies() {
    const tbody = document.querySelector("#s3-therapies-table tbody");
    const countEl = document.getElementById("s3-therapy-count");
    const filterEl = document.getElementById("s3-therapy-filter");
    const searchEl = document.getElementById("s3-therapy-search");
    if (!tbody) return;

    const all = Array.isArray(DATA.therapies) && DATA.therapies.length ? DATA.therapies : FALLBACK_DATA.therapies;
    const grp = filterEl ? filterEl.value : "ALL";
    const q = searchEl ? searchEl.value.trim().toLowerCase() : "";

    const rows = all.filter((r) => {
      if (grp !== "ALL" && classifyTherapyGroup(r) !== grp) return false;
      if (q) {
        const hay = [r.name, r.class, r.mechanism_note, r.distant_egf_impact, r.local_egf_impact].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (countEl) countEl.textContent = "Showing " + rows.length + " of " + all.length + " regimens";
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="7" style="color:var(--muted);">No therapies match your filter.</td></tr>';
      return;
    }

    tbody.innerHTML = rows
      .map((r) => {
        const clsGroup = classifyTherapyGroup(r);
        const tagCls = clsGroup === "Bispecific" ? "s3-tag-blue" : clsGroup === "WT-Sparing" ? "s3-tag-violet" : clsGroup === "Pan-ERBB" ? "s3-tag-low" : "s3-tag-mod";
        return (
          "<tr>" +
          "<td><strong>" + esc(r.name) + "</strong><br><span class=\"s3-tag " + tagCls + "\" style=\"margin-top:0.25rem;\">" + esc(r.class || clsGroup) + "</span></td>" +
          '<td class="num">' + esc(fmtRange(r.mut_ic50_nM, typeof r.mut_ic50_nM === "number" ? "nM" : "")) + "</td>" +
          '<td class="num">' + esc(fmtRange(r.wt_ic50_nM, typeof r.wt_ic50_nM === "number" ? "nM" : "")) + "</td>" +
          '<td class="num">' + esc(fmtRange(r.wt_mut_selectivity)) + "</td>" +
          "<td>" + riskTagHtml(r.distant_egf_impact) + "</td>" +
          "<td>" + riskTagHtml(r.local_egf_impact) + "</td>" +
          "<td>" + esc(r.mechanism_note) + "</td>" +
          "</tr>"
        );
      })
      .join("");
  }

  function classifyTrialCategory(row) {
    const cat = String(row.category || "").toLowerCase();
    const txt = (cat + " " + String(row.study || "") + " " + String(row.indication || "")).toLowerCase();
    if (cat.includes("benchmark") || txt.includes("regranex") || txt.includes("becaplermin") || txt.includes("slade") || txt.includes("pdgf")) return "Benchmark";
    if (cat.includes("mucositis") || cat === "om" || txt.includes("mucositis") || txt.includes("hsct")) return "OM";
    if (cat.includes("rt") || cat.includes("radiation") || txt.includes("radiation") || txt.includes("imrt") || txt.includes("desquamation") || txt.includes("breast")) return "RT";
    return "EGFRi";
  }

  function boolFlag(v, label) {
    const yes = v === true || String(v).toLowerCase() === "yes" || String(v).toLowerCase() === "true";
    return '<span class="s3-tag ' + (yes ? "s3-tag-low" : "s3-tag-high") + '">' + esc(label) + ": " + (yes ? "Yes" : "No") + "</span>";
  }

  function renderTrials() {
    const tbody = document.querySelector("#s3-trials-table tbody");
    const countEl = document.getElementById("s3-trial-count");
    const filterEl = document.getElementById("s3-trial-filter");
    const searchEl = document.getElementById("s3-trial-search");
    if (!tbody) return;

    const all = Array.isArray(DATA.clinical_trials) && DATA.clinical_trials.length ? DATA.clinical_trials : FALLBACK_DATA.clinical_trials;
    const cat = filterEl ? filterEl.value : "ALL";
    const q = searchEl ? searchEl.value.trim().toLowerCase() : "";

    const rows = all.filter((r) => {
      if (cat !== "ALL" && classifyTrialCategory(r) !== cat) return false;
      if (q) {
        const hay = [r.study, r.pmid_or_id, r.indication, r.egf_regimen, r.key_outcome, r.audit_note].join(" ").toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (countEl) countEl.textContent = "Showing " + rows.length + " of " + all.length + " studies";
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="color:var(--muted);">No studies match your filter.</td></tr>';
      return;
    }

    tbody.innerHTML = rows
      .map((r) => {
        const isBench = classifyTrialCategory(r) === "Benchmark";
        const fu = typeof r.followup_weeks === "number" ? r.followup_weeks + " wk" : String(r.followup_weeks || "—") + (String(r.followup_weeks || "").match(/wk|yr|rt|stay/i) ? "" : " wk");
        return (
          '<tr class="' + (isBench ? "s3-row-bench" : "") + '">' +
          "<td><strong>" + esc(r.study) + "</strong><br><code>" + esc(r.pmid_or_id) + "</code></td>" +
          '<td class="num">' + esc(typeof r.n === "number" ? r.n.toLocaleString("en-US") : r.n) + "</td>" +
          "<td>" + esc(r.indication) + "<br><span style=\"font-size:0.78rem;color:var(--muted);\">" + esc(r.egf_regimen) + "</span></td>" +
          '<td class="num">' + esc(fu) + "</td>" +
          '<td><div style="display:flex;flex-direction:column;gap:0.25rem;align-items:flex-start;">' +
          boolFlag(r.egfr_ex20ins_included, "Ex20ins") +
          boolFlag(r.ppp_egf_measured, "PPP EGF") +
          boolFlag(r.pfs_os_measured, "PFS/OS") +
          "</div></td>" +
          "<td>" + esc(r.key_outcome) + (r.audit_note ? "<br><span style=\"font-size:0.79rem;color:var(--muted);\"><strong>Audit:</strong> " + esc(r.audit_note) + "</span>" : "") + "</td>" +
          "</tr>"
        );
      })
      .join("");
  }

  function renderAllTables() {
    renderFormulations();
    renderExposureScenarios();
    renderSubtypes();
    renderTherapies();
    renderTrials();
  }

  function hydrateSummary() {
    fetch("./results/summary.json")
      .then((res) => {
        if (!res.ok) throw new Error("HTTP " + res.status);
        return res.json();
      })
      .then((json) => {
        if (!json || typeof json !== "object") return;
        if (json.constants && typeof json.constants === "object") {
          CONSTANTS = Object.assign({}, DEFAULT_CONSTANTS, json.constants);
        }
        DATA = Object.assign({}, FALLBACK_DATA, json);
        updateSimulator();
        renderAllTables();
        const foot = document.getElementById("sim-formula-foot");
        if (foot && json.study && json.study.version) {
          foot.innerHTML =
            "Hydrated from <code>results/summary.json</code> (v" +
            esc(json.study.version) +
            ") &middot; MW = " +
            CONSTANTS.mw_da.toFixed(1) +
            " Da &middot; True PPP baseline = " +
            CONSTANTS.ppp_baseline_pg_ml +
            " pg/mL (" +
            (CONSTANTS.ppp_baseline_pg_ml * (1000 / CONSTANTS.mw_da)).toFixed(2) +
            " pM) &middot; V<sub>d</sub> = " +
            CONSTANTS.vd_L +
            " L &middot; t<sub>abs</sub> = " +
            CONSTANTS.t_abs_h +
            " h &middot; Ami K<sub>A</sub> = " +
            CONSTANTS.ami_kd_egfr_nM +
            " nM &middot; Ginsburg = " +
            CONSTANTS.ginsburg_threshold_pg_ml.toLocaleString("en-US") +
            " pg/mL.";
        }
      })
      .catch(() => {
        // Offline or pre-fetch fallback already rendered cleanly; no noise.
      });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initMobileMenu();
    initLightbox();
    initSimulator();
    renderAllTables();

    const tf = document.getElementById("s3-therapy-filter");
    const ts = document.getElementById("s3-therapy-search");
    if (tf) tf.addEventListener("change", renderTherapies);
    if (ts) ts.addEventListener("input", renderTherapies);

    const trf = document.getElementById("s3-trial-filter");
    const trs = document.getElementById("s3-trial-search");
    if (trf) trf.addEventListener("change", renderTrials);
    if (trs) trs.addEventListener("input", renderTrials);

    hydrateSummary();
  });
})();
