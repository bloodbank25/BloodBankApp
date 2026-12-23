// =====================================================================
//  دليل الفحوصات + استمارة إحصاء الفحوص المختبرية (وزارة الصحة)
// =====================================================================

// ---------- استمارة إحصاء الفحوص المختبرية (بنفس الرموز الرسمية) ----------
export const STAT_SECTIONS = [
  { code: '0', title: 'كيمياء سريرية', items: [
    ['01', 'B. sugar'], ['02', 'B. urea'], ['03', 'S.creatinine'], ['04', 'Creat clearance'],
    ['05', 'S. uric acid'], ['06', 'S.cholestrol'], ['07', 'S. triglyceride'], ['08', 'HDL'],
    ['09', 'TSB'], ['010', 'Direct S.bilirubin'], ['011', 'Total. S. Protein'], ['012', 'S. albumin'],
    ['013', 'S. calcium'], ['014', 'S.phosphorus'], ['015', 'S.copper'], ['016', 'S.potasium'],
    ['017', 'S.sodium'], ['018', 'S.cloride'], ['019', 'S.iron'], ['020', 'S. amylase'],
    ['021', 'T.IB.C'], ['022', 'S.GOT'], ['023', 'S.GPT'], ['024', 'AlK.phosphatase'],
    ['025', 'Acid.phosphatase'], ['026', 'LDH'], ['027', 'CK'], ['028', 'Prot. Electroph'],
    ['029', 'ABG(BLOOD GAS)'], ['030', 'غربلة حديثي الولادة'], ['031', 'HbA1c'], ['032', 'Ferritin'],
    ['033', 'Folate'], ['034', 'Vit.B12'], ['035', 'Vit D'], ['036', 'Troponin'],
    ['037', 'S.troponin'], ['038', 'LDL'], ['039', 'Zinc'], ['040', 'Mg+'],
    ['041', 'C-PEPTIDE'], ['042', 'CEA'], ['043', 'PR/CR'], ['044', 'LIPASE'],
    ['045', 'L-DENSITY LIPO PROT'], ['046', 'B.J'], ['047', 'CALCITONINE(PCT)'], ['048', 'LACTATE'],
    ['049', 'Tumor marker']
  ]},
  { code: '1', title: 'أمراض الدم', items: [
    ['11', 'HB'], ['12', 'PCV'], ['13', 'WBC'], ['14', 'Platelets count'], ['15', 'Blood Film'],
    ['16', 'ESR'], ['17', 'G6PD'], ['18', 'Hb. electroph'], ['19', 'Sickling test'], ['110', 'Bone Marrow'],
    ['111', 'L.E. Phenom.'], ['112', 'Osmotic fragility'], ['113', 'Bleeding time'], ['114', 'Clotting time'],
    ['115', 'Prothrombin. time'], ['116', 'Partial Thromboplastin'], ['117', 'Fibrinogen degradat.'],
    ['118', 'Factor assay'], ['119', 'RDW'], ['120', 'MCV'], ['121', 'MCH'], ['122', 'MCHC'],
    ['123', 'RBC'], ['124', 'INR'], ['125', 'CBC'], ['126', 'HBSAG'], ['127', 'D-dimer'],
    ['128', 'RETIC COUNT'], ['129', 'HB A1C'], ['130', 'TOXICITY TEST'], ['131', 'other اخرى']
  ]},
  { code: '2', title: 'مصرف الدم', items: [
    ['21', 'Bloodgrp'], ['22', 'Blood Compatibility'], ['23', 'Direct.coomb test'],
    ['24', 'Indirect Coomb test'], ['25', 'Rh-Antibody']
  ]},
  { code: '3', title: 'الأحياء المجهرية', items: [
    ['31', 'Direct smear'], ['32', 'Gram stain'], ['33', 'Culture'], ['34', 'Biochemical test'],
    ['35', 'Serotyping'], ['36', 'Sensitivity test'], ['37', 'Cholera culture'], ['38', 'KLB test'],
    ['39', 'Swab G.C'], ['310', 'AFB direct test'], ['311', 'Direct S.For Fungi'], ['312', 'Fungi culture'],
    ['313', 'Swab-Optheatres'], ['314', 'Whooping cough'], ['315', 'Resistant Bacteria'], ['316', 'Syphilis Elisa'],
    ['317', 'CRP'], ['318', 'Cary blair'], ['319', 'OCCULT BLOOD (FOB)'], ['320', 'GALACTOMANNAN'],
    ['321', 'B-D-GLUCAN'], ['322', 'METHYLENE BLUE'], ['323', 'GIEMSA STAIN'], ['324', 'INDIA INK'],
    ['325', 'H.pylori AB'], ['326', 'LATEX TEST'], ['327', 'CELL COUNT'], ['328', 'BLOOD CULTURE']
  ]},
  { code: '4', title: 'المصول', items: [
    ['41', 'Pregnancy test'], ['42', 'Widal test'], ['43', 'Brucella test'], ['44', 'ASOT'],
    ['45', 'Rheumatoid test'], ['46', 'V.D.R.L test'], ['47', 'T.P.H.A'], ['48', 'Echinococcus test'],
    ['49', 'Antinuclear factor'], ['410', 'S.L.erythem'], ['411', 'infMononucl.'], ['412', 'Toxoplasm. test'],
    ['413', 'Chlamydia test'], ['414', 'Kalazar test'], ['415', 'H-Pylori AB-test'], ['416', 'H.pylori AB']
  ]},
  { code: '5', title: 'النسيج المرضي', items: [
    ['51', 'No.of samples'], ['52', 'No.of slide'], ['53', 'No.of blocks'], ['54', 'No.of special stains'],
    ['55', 'Tumor markers'], ['56', 'URINE CYTOLOGY'], ['57', 'ASCITIC FLUID'], ['58', 'PERICARDIAL FLUID']
  ]},
  { code: '6', title: 'الطفيليات', items: [
    ['61', 'G.S.E'], ['62', 'Urine for Schistosomiasis'], ['63', 'Malaria-B.film'],
    ['64', 'Leishmania smear'], ['65', 'Scabies'], ['66', 'H.pylori AG']
  ]}
];

// ترتيب الأعمدة كما في الاستمارة الورقية (من اليمين لليسار)
export const STAT_LAYOUT = [['0', '5'], ['1', '2', '6'], ['3', '4']];

export const STAT_INDEX = new Map();
for (const s of STAT_SECTIONS) for (const [code, name] of s.items) STAT_INDEX.set(code, { code, name, section: s.code });

// ---------- مجموعات الفحوصات ----------
export const GROUPS = [
  { key: 'chem',  label: 'كيمياء الدم' },
  { key: 'hema',  label: 'أمراض الدم' },
  { key: 'sero',  label: 'المصول والمناعة' },
  { key: 'micro', label: 'الأحياء المجهرية' },
  { key: 'opt',   label: 'فحوصات اختيارية' },
  { key: 'urine', label: 'الإدرار' },
  { key: 'stool', label: 'الخروج' },
  { key: 'other', label: 'أخرى' }
];

const NP = ['Negative', 'Positive'];
const NR = ['Non-reactive', 'Reactive'];
const TITERS = ['Negative', '1/20', '1/40', '1/80', '1/160', '1/320', '1/640'];
const HPF = ['Nil', '0-1', '0-2', '1-2', '2-3', '2-4', '3-5', '4-6', '6-8', '8-10', '10-15', '15-20', '20-25', 'Many', 'Packed'];
const GRADE = ['Nil', 'Trace', '+', '++', '+++', '++++'];

// type: num | select | text | multi
// free: يسمح بكتابة قيمة غير موجودة في القائمة (مثل التعيير)
export const TESTS = [
  // ===== كيمياء الدم =====
  { key: 'bsug',  name: 'B.Sugar',      ar: 'سكر الدم',            group: 'chem', stat: '01',  type: 'num', unit: 'mg/dL', ref: { all: [70, 140] } },
  { key: 'fbs',   name: 'F.B.S',        ar: 'سكر الدم صائم',       group: 'chem', stat: '01',  type: 'num', unit: 'mg/dL', ref: { all: [70, 99] } },
  { key: 'burea', name: 'B.Urea',       ar: 'يوريا الدم',          group: 'chem', stat: '02',  type: 'num', unit: 'mg/dL', ref: { all: [15, 45] } },
  { key: 'scr',   name: 'S.Cr',         ar: 'الكرياتينين',          group: 'chem', stat: '03',  type: 'num', unit: 'mg/dL', ref: { M: [0.7, 1.3], F: [0.6, 1.1] } },
  { key: 'ua',    name: 'U.A',          ar: 'حامض اليوريك',        group: 'chem', stat: '05',  type: 'num', unit: 'mg/dL', ref: { M: [3.4, 7.0], F: [2.4, 6.0] } },
  { key: 'chol',  name: 'Chol',         ar: 'الكوليسترول',          group: 'chem', stat: '06',  type: 'num', unit: 'mg/dL', ref: { all: [null, 200] } },
  { key: 'tg',    name: 'TriG',         ar: 'الدهون الثلاثية',      group: 'chem', stat: '07',  type: 'num', unit: 'mg/dL', ref: { all: [null, 150] } },
  { key: 'hdl',   name: 'HDL',          ar: 'الكوليسترول النافع',   group: 'chem', stat: '08',  type: 'num', unit: 'mg/dL', ref: { M: [40, null], F: [50, null] } },
  { key: 'ldl',   name: 'LDL',          ar: 'الكوليسترول الضار',    group: 'chem', stat: '038', type: 'num', unit: 'mg/dL', ref: { all: [null, 130] } },
  { key: 'tsb',   name: 'T.S.B',        ar: 'البيليروبين الكلي',    group: 'chem', stat: '09',  type: 'num', unit: 'mg/dL', ref: { all: [0.2, 1.2] } },
  { key: 'hba1c', name: 'HbA1c',        ar: 'السكر التراكمي',       group: 'chem', stat: '031', type: 'num', unit: '%',     ref: { all: [4, 5.6] } },

  // ===== أمراض الدم =====
  { key: 'cbc', name: 'CBC', ar: 'صورة الدم الكاملة', group: 'hema', stat: '125', type: 'multi', fields: [
      { key: 'wbc',  label: 'WBC',          type: 'num', unit: '×10³/µL', ref: { all: [4, 11] } },
      { key: 'rbc',  label: 'RBC',          type: 'num', unit: '×10⁶/µL', ref: { M: [4.5, 5.9], F: [4.0, 5.2] } },
      { key: 'hb',   label: 'Hb',           type: 'num', unit: 'g/dL',    ref: { M: [13, 17], F: [12, 15.5] } },
      { key: 'hct',  label: 'HCT (PCV)',    type: 'num', unit: '%',       ref: { M: [40, 52], F: [36, 46] } },
      { key: 'mcv',  label: 'MCV',          type: 'num', unit: 'fL',      ref: { all: [80, 100] } },
      { key: 'mch',  label: 'MCH',          type: 'num', unit: 'pg',      ref: { all: [27, 33] } },
      { key: 'mchc', label: 'MCHC',         type: 'num', unit: 'g/dL',    ref: { all: [32, 36] } },
      { key: 'rdw',  label: 'RDW-CV',       type: 'num', unit: '%',       ref: { all: [11.5, 14.5] } },
      { key: 'plt',  label: 'PLT',          type: 'num', unit: '×10³/µL', ref: { all: [150, 450] } },
      { key: 'mpv',  label: 'MPV',          type: 'num', unit: 'fL',      ref: { all: [7.5, 11.5] } },
      { key: 'neu',  label: 'Neutrophils',  type: 'num', unit: '%',       ref: { all: [40, 75] } },
      { key: 'lym',  label: 'Lymphocytes',  type: 'num', unit: '%',       ref: { all: [20, 45] } },
      { key: 'mon',  label: 'Monocytes',    type: 'num', unit: '%',       ref: { all: [2, 10] } },
      { key: 'eos',  label: 'Eosinophils',  type: 'num', unit: '%',       ref: { all: [0, 6] } },
      { key: 'bas',  label: 'Basophils',    type: 'num', unit: '%',       ref: { all: [0, 1] } }
  ]},
  { key: 'hb',    name: 'Hb',           ar: 'خضاب الدم',            group: 'hema', stat: '11',  type: 'num', unit: 'g/dL',    ref: { M: [13, 17], F: [12, 15.5] } },
  { key: 'pcv',   name: 'PCV',          ar: 'مكداس الدم',           group: 'hema', stat: '12',  type: 'num', unit: '%',       ref: { M: [40, 52], F: [36, 46] } },
  { key: 'wbc',   name: 'WBC',          ar: 'كريات الدم البيض',     group: 'hema', stat: '13',  type: 'num', unit: '×10³/µL', ref: { all: [4, 11] } },
  { key: 'plt',   name: 'PLT',          ar: 'الصفيحات الدموية',     group: 'hema', stat: '14',  type: 'num', unit: '×10³/µL', ref: { all: [150, 450] } },
  { key: 'esr',   name: 'ESR',          ar: 'سرعة الترسيب',         group: 'hema', stat: '16',  type: 'num', unit: 'mm/hr',   ref: { M: [0, 15], F: [0, 20] } },
  { key: 'bt',    name: 'B.T',          ar: 'وقت النزف',            group: 'hema', stat: '113', type: 'num', unit: 'min',     ref: { all: [1, 5] } },
  { key: 'ct',    name: 'C.T',          ar: 'وقت التخثر',           group: 'hema', stat: '114', type: 'num', unit: 'min',     ref: { all: [2, 8] } },
  { key: 'bg',    name: 'Blood Group',  ar: 'فصيلة الدم',           group: 'hema', stat: '21',  type: 'multi', fields: [
      { key: 'abo', label: 'ABO', options: ['A', 'B', 'AB', 'O'] },
      { key: 'rh',  label: 'RH',  options: ['Positive', 'Negative'] }
  ]},

  // ===== المصول والمناعة =====
  { key: 'crp',    name: 'CRP',          ar: 'البروتين التفاعلي',     group: 'sero', stat: '317', type: 'select', options: NP, free: true, ref: { all: [null, 6] }, cutUnit: 'mg/L' },
  { key: 'asot',   name: 'ASOT',         ar: 'أضداد الستربتوليسين',   group: 'sero', stat: '44',  type: 'select', options: ['Negative', 'Positive', '200 IU/mL', '400 IU/mL', '800 IU/mL'], free: true, ref: { all: [null, 200] }, cutUnit: 'IU/mL' },
  { key: 'rf',     name: 'RF',           ar: 'عامل الروماتيزم',       group: 'sero', stat: '45',  type: 'select', options: NP, free: true, ref: { all: [null, 8] }, cutUnit: 'IU/mL' },
  { key: 'vdrl',   name: 'VDRL',         ar: 'فحص الزهري',            group: 'sero', stat: '46',  type: 'select', options: NR },
  { key: 'hcg',    name: 'HCG (Blood)',  ar: 'فحص الحمل بالدم',       group: 'sero', stat: '41',  type: 'select', options: NP, neverAbnormal: true },
  { key: 'widal',  name: 'Widal test',   ar: 'فحص التيفوئيد',         group: 'sero', stat: '42',  type: 'multi', fields: [
      { key: 'to', label: 'TO', options: TITERS, titer: true }, { key: 'th', label: 'TH', options: TITERS, titer: true },
      { key: 'ao', label: 'AO', options: TITERS, titer: true }, { key: 'ah', label: 'AH', options: TITERS, titer: true },
      { key: 'bo', label: 'BO', options: TITERS, titer: true }, { key: 'bh', label: 'BH', options: TITERS, titer: true }
  ], normal: { to: 'Negative', th: 'Negative', ao: 'Negative', ah: 'Negative', bo: 'Negative', bh: 'Negative' } },
  { key: 'rose',   name: 'Rose Bengal',  ar: 'فحص البروسيلا',         group: 'sero', stat: '43',  type: 'select', options: NP },
  { key: 'kalazar',name: 'Kalazar',      ar: 'الليشمانيا الحشوية',    group: 'sero', stat: '414', type: 'select', options: NP },
  { key: 'hbsag',  name: 'HBsAg',        ar: 'التهاب الكبد B',        group: 'sero', stat: '126', type: 'select', options: NP },
  { key: 'hpab',   name: 'H.pylori Ab',  ar: 'جرثومة المعدة (دم)',    group: 'sero', stat: '415', type: 'select', options: NP },
  { key: 'toxo',   name: 'Toxoplasma',   ar: 'داء المقوسات',          group: 'sero', stat: '412', type: 'select', options: ['Negative', 'IgG Positive', 'IgM Positive', 'IgG & IgM Positive'] },

  // ===== الأحياء المجهرية =====
  { key: 'zn',     name: 'Z-N stain',    ar: 'صبغة زيل نيلسن (AFB)',  group: 'micro', stat: '310', type: 'select', options: ['No AFB seen', 'AFB seen (scanty)', 'AFB seen (+)', 'AFB seen (++)', 'AFB seen (+++)'] },
  { key: 'klb',    name: 'KLB stain',    ar: 'عصيات الخناق',          group: 'micro', stat: '38',  type: 'select', options: ['Not seen', 'Seen'] },
  { key: 'gram',   name: 'Gram stain',   ar: 'صبغة غرام',             group: 'micro', stat: '32',  type: 'text', suggestions: ['No organism seen', 'Gram positive cocci', 'Gram negative bacilli', 'Gram negative diplococci', 'Gram positive bacilli', 'Yeast cells seen'] },

  // ===== فحوصات اختيارية =====
  { key: 'sgot',   name: 'SGOT',         ar: 'إنزيم الكبد AST',       group: 'opt', stat: '022', type: 'num', unit: 'U/L',    ref: { all: [null, 40] } },
  { key: 'sgpt',   name: 'SGPT',         ar: 'إنزيم الكبد ALT',       group: 'opt', stat: '023', type: 'num', unit: 'U/L',    ref: { all: [null, 41] } },
  { key: 'alp',    name: 'AL.PH',        ar: 'الفوسفاتاز القلوي',     group: 'opt', stat: '024', type: 'num', unit: 'U/L',    ref: { all: [40, 130] } },
  { key: 'na',     name: 'Na',           ar: 'الصوديوم',              group: 'opt', stat: '017', type: 'num', unit: 'mmol/L', ref: { all: [135, 145] } },
  { key: 'k',      name: 'K',            ar: 'البوتاسيوم',            group: 'opt', stat: '016', type: 'num', unit: 'mmol/L', ref: { all: [3.5, 5.1] } },

  // ===== الإدرار =====
  { key: 'gue',    name: 'GUE',          ar: 'فحص الإدرار العام',     group: 'urine', stat: '62', type: 'multi', fields: [
      { key: 'app',   label: 'Appearance',      options: ['Clear', 'Slightly turbid', 'Turbid'], normalSet: ['Clear', 'Slightly turbid'] },
      { key: 'col',   label: 'Colour',          options: ['Pale yellow', 'Yellow', 'Dark yellow', 'Amber', 'Reddish', 'Red', 'Brown'], normalSet: ['Pale yellow', 'Yellow', 'Dark yellow', 'Amber'] },
      { key: 'react', label: 'Reaction',        options: ['Acidic', 'Neutral', 'Alkaline'] },
      { key: 'sg',    label: 'SP.GR',           options: ['1.005', '1.010', '1.015', '1.020', '1.025', '1.030'], free: true },
      { key: 'alb',   label: 'Albumin',         options: GRADE, normalSet: ['Nil'] },
      { key: 'sugar', label: 'Sugar',           options: GRADE, normalSet: ['Nil'] },
      { key: 'bile',  label: 'Bile Pigment',    options: ['Nil', '+', '++', '+++'], normalSet: ['Nil'] },
      { key: 'pus',   label: 'Pus Cell',        options: HPF, free: true, unit: '/HPF', hpfMax: 5 },
      { key: 'rbc',   label: 'RBCs',            options: HPF, free: true, unit: '/HPF', hpfMax: 2 },
      { key: 'epi',   label: 'Epithelial Cell', options: ['Nil', 'Few', '+', '++', '+++'], free: true },
      { key: 'cry',   label: 'Crystals',        options: ['Nil', 'Ca. oxalate +', 'Ca. oxalate ++', 'Uric acid +', 'Amorphous urate +', 'Amorphous phosphate +', 'Triple phosphate +'], free: true, abnormalRe: /triple|cystine|leucine|tyrosine/i },
      { key: 'cast',  label: 'Casts',           options: ['Nil', 'Hyaline', 'Granular', 'RBC cast', 'WBC cast'], free: true, normalSet: ['Nil', 'Hyaline'] },
      { key: 'muc',   label: 'Mucous',          options: ['Nil', '+', '++', '+++'] },
      { key: 'oth',   label: 'Others',          options: ['Nil', 'Bacteria +', 'Yeast cells', 'Trichomonas vaginalis', 'Sperms'], free: true, normalSet: ['Nil', 'Sperms'] },
      { key: 'bilh',  label: 'Bilharzia Ova',   options: ['Not seen', 'Seen (S. haematobium)'], normalSet: ['Not seen'] }
  ], normal: { app: 'Clear', col: 'Yellow', react: 'Acidic', sg: '1.020', alb: 'Nil', sugar: 'Nil', bile: 'Nil', pus: '0-1', rbc: '0-1', epi: 'Few', cry: 'Nil', cast: 'Nil', muc: 'Nil', oth: 'Nil', bilh: 'Not seen' } },
  { key: 'pt',     name: 'PT (Urine)',   ar: 'فحص الحمل بالإدرار',    group: 'urine', stat: '41', type: 'select', options: NP, neverAbnormal: true },

  // ===== الخروج =====
  { key: 'gse',    name: 'GSE',          ar: 'فحص الخروج العام',      group: 'stool', stat: '61', type: 'multi', fields: [
      { key: 'col',  label: 'Colour',        options: ['Brown', 'Yellow', 'Green', 'Black', 'Reddish'], normalSet: ['Brown', 'Yellow', 'Green'] },
      { key: 'cons', label: 'Consistency',   options: ['Formed', 'Semi-formed', 'Soft', 'Loose', 'Watery', 'Mucoid', 'Bloody'], normalSet: ['Formed', 'Semi-formed', 'Soft'] },
      { key: 'pus',  label: 'Pus Cell',      options: HPF, free: true, unit: '/HPF', hpfMax: 5 },
      { key: 'rbc',  label: 'RBCs',          options: HPF, free: true, unit: '/HPF', hpfMax: 2 },
      { key: 'ova',  label: 'Ova / Cyst',    options: ['Not seen', 'E. histolytica cyst', 'E. histolytica trophozoite', 'G. lamblia cyst', 'G. lamblia trophozoite', 'H. nana ova', 'A. lumbricoides ova', 'E. vermicularis ova'], free: true, normalSet: ['Not seen', 'Nil'] },
      { key: 'oth',  label: 'Others',        options: ['Nil', 'Fat globules', 'Undigested food', 'Yeast cells', 'Starch'], free: true }
  ], normal: { col: 'Brown', cons: 'Formed', pus: '0-1', rbc: '0-1', ova: 'Not seen', oth: 'Nil' } },
  { key: 'fob',    name: 'Occult blood', ar: 'الدم الخفي',            group: 'stool', stat: '319', type: 'select', options: NP },
  { key: 'hpag',   name: 'H.pylori Ag',  ar: 'جرثومة المعدة (خروج)',  group: 'stool', stat: '66',  type: 'select', options: NP },

  // ===== أخرى =====
  { key: 'other',  name: 'Other test',   ar: 'فحص آخر',               group: 'other', stat: '',   type: 'text' }
];

// فحوصات السجلات الخاصة (لاحتساب الإحصاء الشهري)
export const SPECIAL_COUNTERS = [
  { key: 'malaria',        name: 'Malaria B.film (سجل الملاريا)',   stat: '63' },
  { key: 'newborn',        name: 'غربلة حديثي الولادة',              stat: '030' },
  { key: 'prenatal_hiv',   name: 'HIV (فيروسات الحوامل)',           stat: '' },
  { key: 'prenatal_hcv',   name: 'HCV (فيروسات الحوامل)',           stat: '' },
  { key: 'prenatal_hbsag', name: 'HBsAg (فيروسات الحوامل)',         stat: '126' },
  { key: 'prenatal_vdrl',  name: 'VDRL (فيروسات الحوامل)',          stat: '46' }
];

// حزم سريعة لاختيار الفحوصات
export const PACKAGES = [
  { label: 'GUE', tests: ['gue'] },
  { label: 'Hb', tests: ['hb'] },
  { label: 'GUE + Hb', tests: ['gue', 'hb'] },
  { label: 'سكر الدم', tests: ['bsug'] },
  { label: 'وظائف الكلى', tests: ['burea', 'scr', 'ua'] },
  { label: 'الدهون', tests: ['chol', 'tg', 'hdl', 'ldl'] },
  { label: 'وظائف الكبد', tests: ['sgot', 'sgpt', 'alp', 'tsb'] },
  { label: 'Widal', tests: ['widal'] },
  { label: 'فصيلة الدم', tests: ['bg'] },
  { label: 'فحص الحمل', tests: ['pt'] },
  { label: 'GSE', tests: ['gse'] },
  { label: 'متابعة حامل', tests: ['hb', 'bg', 'gue', 'bsug'] },
  { label: 'CBC', tests: ['cbc'] }
];

// ---------- حدود السلامة ----------
/** حدود حرجة مقترحة (تستوجب إبلاغ الطبيب فوراً) – يعدّلها مدير النظام من دليل الفحوصات بعد موافقة مسؤول المختبر */
export const CRITICAL = {
  hb: [7, 20], pcv: [20, 60], wbc: [2, 30], plt: [50, 1000], bsug: [50, 400], fbs: [50, 400],
  burea: [null, 200], scr: [null, 5], na: [120, 160], k: [2.8, 6.2]
};
/** قيم غير معقولة خارج هذه الحدود: غالباً خطأ كتابة (فاصلة منسية أو وحدة مختلفة) فيُطلب التأكيد قبل الحفظ */
const PLAUSIBLE = {
  hb: [1, 25], pcv: [5, 75], hct: [5, 75], wbc: [0.1, 500], plt: [1, 2000], rbc: [0.5, 10], mcv: [40, 150], mch: [10, 50], mchc: [15, 45],
  rdw: [5, 40], mpv: [3, 20], neu: [0, 100], lym: [0, 100], mon: [0, 100], eos: [0, 100], bas: [0, 100],
  bsug: [10, 1500], fbs: [10, 1500], burea: [2, 500], scr: [0.1, 30], ua: [0.5, 30], chol: [30, 1500], tg: [10, 6000], hdl: [3, 200], ldl: [5, 800],
  tsb: [0, 60], hba1c: [2, 20], esr: [0, 200], bt: [0, 60], ct: [0, 60], sgot: [1, 10000], sgpt: [1, 10000], alp: [5, 5000], na: [90, 200], k: [1, 12]
};
/** حقول CBC المرتبطة بفحوصات مفردة */
const CBC_TWIN = { hb: 'hb', hct: 'pcv', wbc: 'wbc', plt: 'plt' };
/** فحوصات تختلف قيمها الطبيعية كثيراً عند الأطفال: لا تُطبَّق عليها قيم البالغين دون 15 سنة */
const CHILD_DIFFERS = new Set(['pcv', 'hct', 'wbc', 'rbc', 'mcv', 'mch', 'mchc', 'rdw', 'neu', 'lym', 'mon', 'eos', 'alp', 'scr', 'ua']);
/** الحد الأدنى للخضاب عند الأطفال (منظمة الصحة العالمية): [من عمر بالسنوات، إلى، الحد] */
const CHILD_HB = [[0.5, 2, 10.5], [2, 5, 11], [5, 12, 11.5], [12, 15, 12]];

// ---------- الدمج مع تعديلات الإعدادات ----------
const BASE = new Map(TESTS.map(t => [t.key, t]));
let merged = new Map(BASE);
let specialStat = new Map(SPECIAL_COUNTERS.map(s => [s.key, s.stat]));

/** فحوصات أضافها المختبر من الإعدادات: { key, name, ar, group, kind: num | posneg | text, unit, lo, hi, stat, hidden } */
const fromCustom = c => ({
  key: c.key, name: c.name, ar: c.ar || '', group: GROUPS.some(g => g.key === c.group) ? c.group : 'other', stat: c.stat || '', custom: true, hidden: !!c.hidden,
  ...(c.kind === 'num' ? { type: 'num', unit: c.unit || '', ref: { all: [c.lo ?? null, c.hi ?? null] } }
    : c.kind === 'posneg' ? { type: 'select', options: NP, free: true } : { type: 'text' })
});

export function applyCatalogOverrides(overrides = {}, customTests = []) {
  merged = new Map();
  for (const t of TESTS) {
    const o = overrides[t.key] || {};
    const copy = { ...t };
    if (o.stat !== undefined) copy.stat = o.stat;
    // ref = { all:[lo,hi] } أو { M:[lo,hi], F:[lo,hi] }
    if (t.ref && o.ref && (o.ref.all || o.ref.M || o.ref.F)) copy.ref = o.ref;
    if (CRITICAL[t.key] || o.crit) copy.crit = o.crit || CRITICAL[t.key];
    if (o.hidden) copy.hidden = true;
    merged.set(t.key, copy);
  }
  for (const c of customTests || []) if (c && c.key && c.name && !merged.has(c.key)) merged.set(c.key, fromCustom(c));
  // حقول CBC: القيم الطبيعية لـ Hb / PCV / WBC / PLT هي نفسها قيم الفحوصات المفردة، والبقية تُعدّل منفردة
  const cbc = merged.get('cbc');
  const own = (overrides.cbc && overrides.cbc.fields) || {};
  cbc.fields = cbc.fields.map(f => {
    const twin = CBC_TWIN[f.key] && merged.get(CBC_TWIN[f.key]);
    return { ...f, ref: twin ? twin.ref : (own[f.key] || f.ref), crit: twin ? twin.crit : undefined };
  });
  specialStat = new Map(SPECIAL_COUNTERS.map(s => [s.key, (overrides[s.key] && overrides[s.key].stat !== undefined) ? overrides[s.key].stat : s.stat]));
}

export const getTest = key => merged.get(key);
export const allTests = () => [...merged.values()];
export const activeTests = () => allTests().filter(t => !t.hidden);
export const specialStatCode = key => specialStat.get(key) || '';
export const testLabel = key => (merged.get(key) || { name: key }).name;

// ---------- قراءة الأرقام ----------
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩', FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
export const latinDigits = v => String(v ?? '').replace(/[٠-٩]/g, d => AR_DIGITS.indexOf(d)).replace(/[۰-۹]/g, d => FA_DIGITS.indexOf(d));

/**
 * قراءة نتيجة رقمية كما يكتبها الموظف: أرقام عربية أو إنكليزية، فاصلة أو نقطة، ‎<5‎ أو ‎>400‎، ‏HI / LO.
 * يعيد { text, n, op } أو { error } – ولا يغيّر القيمة بصمت أبداً. النص الفارغ يعيد { text: '' }.
 */
export function parseNum(input) {
  let s = latinDigits(input).trim().replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, '');
  if (!s) return { text: '' };
  if (/^(hi|high)$/i.test(s)) return { text: 'HI', op: 'HI', n: Infinity };
  if (/^(lo|low)$/i.test(s)) return { text: 'LO', op: 'LO', n: -Infinity };
  if (/^[<>]?\d{1,3}[,،٬]\d{3}$/.test(s)) return { error: 'هل الفاصلة عشرية أم للآلاف؟ اكتب الرقم بنقطة (9.8) أو دون فاصلة (1200)' };
  s = s.replace(/[,،٫]/g, '.');
  const m = /^([<>]?)(\d+(?:\.\d+)?|\.\d+)$/.exec(s);
  if (!m) return { error: 'رقم غير صحيح' };
  const text = m[1] + (m[2].startsWith('.') ? '0' + m[2] : m[2]);
  return { text, op: m[1], n: Number(m[2]) };
}

// ---------- تقييم النتائج ----------
/** who: الجنس ('M' | 'F') أو سجل المراجع كاملاً { sex, age, ageUnit, pregnant } */
const person = who => (who && typeof who === 'object' ? who : { sex: who });
export function ageInYears(p) {
  const a = parseFloat(latinDigits(p.age));
  if (isNaN(a)) return null;
  return p.ageUnit === 'm' ? a / 12 : p.ageUnit === 'd' ? a / 365 : a;
}

/** هل تُفسَّر هذه القيمة حسب العمر (طفل ولا توجد له قيم معتمدة في الدليل)؟ */
export function ageDependent(test, who) {
  if (!test || !test.ref) return false;
  const a = ageInYears(person(who));
  if (a == null || a >= 15) return false;
  if (test.key === 'hb') return a < 0.5;
  if (test.key === 'tsb' || test.key === 'bsug' || test.key === 'fbs') return a < 28 / 365;
  return CHILD_DIFFERS.has(test.key);
}

export function refFor(test, who) {
  if (!test || !test.ref || ageDependent(test, who)) return null;
  const p = person(who);
  if (test.key === 'hb') {
    const a = ageInYears(p);
    const row = a == null ? null : CHILD_HB.find(([lo, hi]) => a >= lo && a < hi);
    if (row) return [row[2], null];
  }
  const r = test.ref.all || (p.sex === 'F' ? (test.ref.F || test.ref.M) : (test.ref.M || test.ref.F));
  // الحامل: الخضاب 11 والمكداس 33 كحد أدنى
  if (r && p.sex === 'F' && p.pregnant && (test.key === 'hb' || test.key === 'pcv' || test.key === 'hct')) return [Math.min(r[0] ?? 99, test.key === 'hb' ? 11 : 33), r[1]];
  return r;
}

const rangeText = r => {
  if (!r) return '';
  const [lo, hi] = r;
  if (lo == null && hi != null) return `≤ ${hi}`;
  if (hi == null && lo != null) return `≥ ${lo}`;
  if (lo != null && hi != null) return `${lo} – ${hi}`;
  return '';
};

/** نص القيمة الطبيعية للعرض والطباعة (للأرقام وللفحوصات الوصفية) */
export function refText(test, who) {
  if (!test) return '';
  if (ageDependent(test, who)) return 'حسب العمر';
  if (test.titer) return '< 1/160';
  if (test.hpfMax != null) return `0 – ${test.hpfMax}`;
  if (test.type === 'num') return rangeText(refFor(test, who));
  if (test.neverAbnormal) return '';
  const first = (test.normalSet || test.options || [])[0] || '';
  if (test.normalSet) return first;
  if (/^(negative|non-reactive|not seen|no afb seen)$/i.test(first)) {
    const cut = rangeText(refFor(test, who));
    return cut ? `${first} (${cut} ${test.cutUnit || ''})`.replace(' )', ')') : first;
  }
  return '';
}

const NEG_RE = /(negative|non[\s-]?reactive|not\s+seen|^nil$|^none$|no\s+afb|no\s+organism|^-$|سالب|سلبي|لا\s*يوجد)/i;
const POS_RE = /(positive|reactive|seen|\+|موجب|إيجابي|ايجابي)/i;

export function textIsAbnormal(v) {
  const s = String(v || '').trim();
  if (!s) return false;
  if (NEG_RE.test(s)) return false;
  return POS_RE.test(s);
}

function titerValue(v) {
  const m = latinDigits(v).match(/1\s*[/:]\s*(\d+)/);
  return m ? +m[1] : 0;
}

const isEmpty = value => value == null || value === '' || (typeof value === 'object' && !Object.values(value).some(v => v));

/** مقارنة رقم بحدّين: 'H' | 'L' | '' */
function compare(p, r) {
  if (!r || p.error || p.text === '') return '';
  const [lo, hi] = r;
  if (p.op === 'HI') return 'H';
  if (p.op === 'LO') return 'L';
  if (p.op === '<') return lo != null && p.n <= lo ? 'L' : '';
  if (p.op === '>') return hi != null && p.n >= hi ? 'H' : '';
  if (lo != null && p.n < lo) return 'L';
  if (hi != null && p.n > hi) return 'H';
  return '';
}

/** يعيد: 'H' | 'L' | 'A' (غير طبيعي) | '' (طبيعي) | null (لا توجد نتيجة) */
export function flagFor(test, value, who) {
  if (!test) return null;
  if (isEmpty(value)) return null;
  if (test.type === 'num') {
    const p = parseNum(value);
    return p.error ? 'A' : compare(p, refFor(test, who));
  }
  if (test.neverAbnormal) return '';
  if (test.type === 'select' || test.type === 'text') {
    if (test.type === 'text' && test.key !== 'gram') return '';
    if (test.key === 'gram') return /no organism/i.test(value) ? '' : (value ? 'A' : '');
    // CRP / ASOT / RF بقيمة رقمية: تُقارن بحد العُدّة المستخدمة
    const m = test.cutUnit && !NEG_RE.test(value) && latinDigits(value).replace(/[,٫]/g, '.').match(/([<>]?)\s*(\d+(?:\.\d+)?)/);
    if (m) return compare({ op: m[1], n: Number(m[2]) }, refFor(test, who)) ? 'A' : (POS_RE.test(value) ? 'A' : '');
    return textIsAbnormal(value) ? 'A' : '';
  }
  if (test.type === 'multi') {
    for (const f of test.fields) {
      if (fieldIsAbnormal(f, value[f.key], who)) return 'A';
    }
    return '';
  }
  return '';
}

/** علامة حقل رقمي داخل فحص مركّب (مثل CBC): 'H' | 'L' | '' */
export function fieldFlag(f, v, who) {
  if (f.type !== 'num' || v === '' || v == null) return '';
  return compare(parseNum(v), refFor(f, who));
}

export function fieldIsAbnormal(f, v, who) {
  if (!v) return false;
  if (f.type === 'num') return !!fieldFlag(f, v, who);
  if (f.titer) return titerValue(v) >= 160;
  const s = latinDigits(v).trim();
  if (f.hpfMax != null) {
    if (/^(nil|none|no|-)$/i.test(s) || NEG_RE.test(s)) return false;
    const nums = s.match(/\d+/g);
    return nums ? Math.max(...nums.map(Number)) > f.hpfMax : true; // Many / Packed / Full
  }
  if (f.normalSet) return !NEG_RE.test(s) && !f.normalSet.some(x => x.toLowerCase() === s.toLowerCase());
  if (f.abnormalRe) return f.abnormalRe.test(s);
  return false;
}

/** قائمة القيم الرقمية في نتيجة فحص: [{ test, label, value }] */
function numericParts(t, value) {
  if (!t || isEmpty(value)) return [];
  if (t.type === 'num') return [{ f: t, label: t.name, value }];
  if (t.type === 'multi') return t.fields.filter(f => f.type === 'num' && value[f.key]).map(f => ({ f, label: `${t.name} – ${f.label}`, value: value[f.key] }));
  return [];
}

/** قيم خارج المعقول (غالباً خطأ كتابة) */
export function implausible(t, value) {
  return numericParts(t, value).filter(({ f, value: x }) => {
    const p = parseNum(x), lim = PLAUSIBLE[f.key];
    return lim && Number.isFinite(p.n) && (p.n < lim[0] || p.n > lim[1]);
  }).map(({ f, label, value: x }) => ({ label, value: x, unit: f.unit || '', range: `${PLAUSIBLE[f.key][0]} – ${PLAUSIBLE[f.key][1]}` }));
}

/** قيم حرجة تستوجب إبلاغ الطبيب فوراً */
export function criticals(t, value) {
  return numericParts(t, value).filter(({ f, value: x }) => {
    const p = parseNum(x);
    if (!f.crit || p.error || p.text === '') return false;
    const [lo, hi] = f.crit;
    if (p.op === 'HI') return hi != null;
    if (p.op === 'LO') return lo != null;
    return (lo != null && p.n < lo && p.op !== '>') || (hi != null && p.n > hi && p.op !== '<');
  }).map(({ f, label, value: x }) => ({ label, value: x, unit: f.unit || '' }));
}
export const visitCriticals = v => (v.tests || []).flatMap(k => criticals(getTest(k), (v.results || {})[k]));

/** ملاحظات تطابق حسابي في CBC (تنبيه فقط ولا تمنع الحفظ) */
export function cbcNotes(val) {
  if (!val || typeof val !== 'object') return [];
  const g = k => { const p = parseNum(val[k]); return val[k] && Number.isFinite(p.n) && !p.op ? p.n : null; };
  const out = [];
  const diff = ['neu', 'lym', 'mon', 'eos', 'bas'].map(g);
  if (diff.every(x => x != null)) {
    const sum = Math.round(diff.reduce((a, b) => a + b, 0) * 10) / 10;
    if (sum < 98 || sum > 102) out.push(`مجموع العد التفريقي ${sum}% (يجب أن يقارب 100%)`);
  }
  const hb = g('hb'), hct = g('hct'), rbc = g('rbc'), mcv = g('mcv'), mch = g('mch');
  if (hb && hct && Math.abs(hct - 3 * hb) > Math.max(4, hb * 0.4)) out.push(`HCT ‏${hct} لا يتناسب مع Hb ‏${hb} (المتوقع نحو ${Math.round(hb * 3)})`);
  if (hct && rbc && mcv && Math.abs(mcv - hct * 10 / rbc) / mcv > 0.07) out.push(`MCV ‏${mcv} لا يطابق المحسوب ${(hct * 10 / rbc).toFixed(1)}`);
  if (hb && rbc && mch && Math.abs(mch - hb * 10 / rbc) / mch > 0.07) out.push(`MCH ‏${mch} لا يطابق المحسوب ${(hb * 10 / rbc).toFixed(1)}`);
  return out;
}

/** هل اكتملت نتيجة الفحص؟ (فصيلة الدم تحتاج ABO و RH، و CBC يحتاج الحقول الأساسية) */
const REQUIRED_FIELDS = { bg: ['abo', 'rh'], cbc: ['wbc', 'hb', 'hct', 'plt'] };
export function isComplete(key, value) {
  if (!hasResult(value)) return false;
  return !(REQUIRED_FIELDS[key] || []).some(f => !value[f]);
}
export const missingFields = (key, value) => {
  const t = getTest(key);
  return (REQUIRED_FIELDS[key] || []).filter(f => !(value || {})[f]).map(f => (t.fields.find(x => x.key === f) || {}).label);
};

/** نص مختصر للنتيجة */
export function resultText(test, value) {
  if (value == null || value === '') return '';
  if (test && test.type === 'multi' && typeof value === 'object') {
    if (test.key === 'bg') {
      const abo = value.abo || '', rh = value.rh ? (value.rh === 'Positive' ? '+' : '−') : '';
      return (abo + rh) || '';
    }
    return test.fields.filter(f => value[f.key]).map(f => `${f.label}: ${value[f.key]}`).join('، ');
  }
  return String(value);
}

export function hasResult(value) {
  if (value == null || value === '') return false;
  if (typeof value === 'object') return Object.values(value).some(v => v !== '' && v != null);
  return true;
}

// ---------- قوائم عامة ----------
export const MARITAL = ['متزوجة', 'عزباء', 'أرملة', 'مطلقة'];
export const MALARIA_RESULTS = ['Negative', 'P. vivax', 'P. falciparum', 'Mixed infection'];
export const PRENATAL_TESTS = [
  { key: 'hiv', label: 'HIV' }, { key: 'hcv', label: 'HCV' }, { key: 'hbsag', label: 'HBsAg' }, { key: 'vdrl', label: 'VDRL' }
];
export const PRENATAL_OPTIONS = [
  { v: '', l: 'لم يُجرَ' }, { v: 'pending', l: 'قيد الانتظار' }, { v: 'Negative', l: 'Negative' }, { v: 'Positive', l: 'Positive' }
];
export const NB_SAMPLE_TYPES = ['عينة لأول مرة', 'عينة فحص توكيدي', 'عينة فحص متابعة', 'عينة مكررة (غير صالحة)'];
export const NB_FEEDING = ['طبيعية', 'صناعية', 'مختلطة'];
export const NB_STATUS = ['تم سحب العينة', 'أُرسلت إلى المختبر المركزي', 'النتيجة طبيعية', 'النتيجة غير طبيعية – استدعاء', 'العينة مرفوضة – تُعاد'];
export const MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
