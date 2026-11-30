/* ============================================================
   동의어 사전 — 한영 표기 차이를 한 묶음으로 정규화
   형식: 대표어(canonical) -> 같은 뜻으로 취급할 표기들
   scorer.js 가 이 사전을 양방향 인덱스로 펼쳐서 사용.
   ============================================================ */
window.JOBFIT_SYNONYMS = {
  /* 언어 · 도구 */
  "python": ["파이썬", "python3"],
  "r": ["r언어", "r language"],
  "sql": ["에스큐엘", "쿼리", "query", "mysql", "postgresql", "bigquery", "query 작성"],
  "git": ["깃", "github", "깃허브", "버전관리"],
  "linux": ["리눅스", "unix", "shell", "bash", "쉘"],
  "docker": ["도커", "container", "컨테이너"],
  "kubernetes": ["쿠버네티스", "k8s"],
  "airflow": ["에어플로우", "apache airflow", "워크플로우 오케스트레이션"],
  "spark": ["스파크", "apache spark"],
  "aws": ["클라우드", "cloud", "gcp", "azure"],
  "tableau": ["태블로", "bi 도구", "bi tool", "looker", "redash", "superset", "power bi"],
  "excel": ["엑셀", "스프레드시트"],

  /* 머신러닝 · 딥러닝 */
  "machine learning": ["머신러닝", "기계학습", "ml", "머신러닝 모델링", "ml 모델링"],
  "deep learning": ["딥러닝", "심층학습", "dl", "신경망", "neural network"],
  "pytorch": ["파이토치", "torch"],
  "tensorflow": ["텐서플로우", "keras", "케라스"],
  "computer vision": ["컴퓨터비전", "비전", "vision", "영상처리", "이미지 분석", "영상 분석", "image"],
  "nlp": ["자연어처리", "자연어", "텍스트 분석", "language model", "llm", "대규모 언어모델"],
  "model evaluation": ["모델 평가", "평가지표", "성능 평가", "metric", "auc", "validation", "검증"],
  "feature engineering": ["피처 엔지니어링", "변수 생성", "특징 추출", "feature extraction"],
  "data preprocessing": ["데이터 전처리", "전처리", "preprocessing", "데이터 정제", "cleaning", "증강", "augmentation"],
  "multimodal": ["멀티모달", "multi-modal", "멀티모달 딥러닝"],
  "paper implementation": ["논문 구현", "논문 재현", "reproduction", "논문 검증", "sota", "최신 연구 동향"],
  "statistics": ["통계", "통계학", "statistical", "가설검정", "유의성", "생존분석", "survival analysis"],
  "ab test": ["a/b 테스트", "ab 테스트", "실험 설계", "experiment", "ab test"],
  "mlops": ["엠엘옵스", "모델 배포", "model serving", "서빙", "ci/cd", "모델 운영"],
  "data pipeline": ["데이터 파이프라인", "파이프라인", "etl", "elt", "데이터 적재", "배치"],
  "dashboard": ["대시보드", "리포팅", "보고서 자동화", "시각화", "visualization"],
  "kpi": ["지표", "지표 설계", "핵심지표", "metric 설계", "퍼널", "funnel", "리텐션", "retention"],

  /* 신호 · 시계열 */
  "time series": ["시계열", "시계열 분석", "시계열 데이터", "temporal"],
  "biosignal": ["생체신호", "생체 신호", "bio signal", "physiological signal", "생체데이터"],
  "ppg": ["광용적맥파", "rppg", "맥파"],
  "ecg": ["심전도", "ekg"],
  "eeg": ["뇌파"],
  "hrv": ["심박변이도", "심박 변이도", "heart rate variability", "심박수 변동"],
  "signal processing": ["신호 처리", "신호 전처리", "필터링", "filtering", "noise", "잡음 제거"],
  "wearable": ["웨어러블", "스마트워치", "wearable device"],

  /* 의료 · 바이오 */
  "medical imaging": ["의료영상", "의료 영상", "ct", "mri", "x-ray", "엑스레이", "radiology", "dicom"],
  "digital pathology": ["디지털 병리", "병리", "pathology", "wsi", "whole slide image", "조직 슬라이드", "ihc"],
  "biomarker": ["바이오마커", "바이오 마커", "동반진단", "companion diagnostics"],
  "clinical data": ["임상데이터", "임상 데이터", "임상시험", "clinical trial", "ehr", "emr", "의무기록"],
  "rwd": ["real world data", "실사용데이터", "rwe", "real world evidence", "실사용증거", "관찰연구"],
  "omop": ["omop-cdm", "cdm", "공통데이터모델", "코호트 구축", "cohort"],
  "bioinformatics": ["바이오인포매틱스", "생명정보", "생명정보학", "계산생물학", "computational biology"],
  "ngs": ["차세대염기서열", "sequencing", "시퀀싱", "fastq", "variant calling", "변이검출"],
  "omics": ["오믹스", "멀티오믹스", "multi-omics", "유전체", "genomics", "전사체", "transcriptome", "rna-seq"],
  "single cell": ["단일세포", "scrna-seq", "single-cell", "공간전사체", "spatial transcriptomics"],
  "drug interaction": ["약물 상호작용", "ddi", "병용금기", "dur"],
  "healthcare": ["헬스케어", "의료", "보건", "digital health", "디지털 헬스"],

  /* 태도 · 일반 */
  "communication": ["커뮤니케이션", "협업", "collaboration", "문서화", "documentation"],
  "portfolio": ["포트폴리오", "프로젝트 경험", "project experience"],
  "data analysis": ["데이터 분석", "분석", "analytics", "데이터 기반 의사결정"],
  "research": ["연구", "r&d", "연구개발", "실험 설계·분석"]
};
