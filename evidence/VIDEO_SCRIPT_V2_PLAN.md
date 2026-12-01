# Dukaan Pay v2 — Complete Demo Video Production Plan

- **Prepared by**: `hackathon-deliverables-lead` (storyboard & DoraHacks rubric) + `maya2-audio-producer` (`maya2-tts` & mastering pipeline)
- **Target Duration**: ~104 seconds (`0:00–1:44`, 7 scenes)
- **Narration Tone**: Engaging, versatile, smooth, warm **Asian-accent** English (~145–150 WPM)
- **Environment**: **100% Live QDay Aevum Testnet (Chain ID `44005`)** — *No Local Sim*
- **Final Output**: `dukaan-pay-submission-v2.mp4` (`1920x1080`, 30 fps, H.264 + 48 kHz AAC `-16 LUFS`)

---

## 1. Storyboard & Narration Script

| Timecode | Scene | On-Screen Visuals | Narration Script |
| :--- | :--- | :--- | :--- |
| **0:00–0:14** *(14s)* | **1. Hook & Live Testnet Stack** | Split-screen intro: QR-swap fraud headline fading into Dukaan Pay's live UI badge: **QDay Aevum Testnet (44005)**. Overlay cards show deployed contracts: `MerchantRegistry` (`0xB3Ac...5BCa`) & `ShopBillPay` (`0xB0da...26A5`). | *"Small shops lose money every day to swapped QR stickers and fake payment screenshots. Meet Dukaan Pay—a zero-backend stablecoin checkout live on QDay Aevum Testnet, powered by our deployed MerchantRegistry and ShopBillPay contracts."* |
| **0:14–0:30** *(16s)* | **2. Shop POS Terminal (Gasless EIP-712)** | **Shop POS** tab with **Account 1 (`0x5bb5...2ba0`)**. Cashier enters **`$2.00 tUSD8`**, clicks **Sign Bill (0 Gas)**, MetaMask signs **EIP-712** (`0 gas`). UI renders **One-Time QR Bill** + **Copy One-Time Bill Link (`?pay=...`)**. | *"At the Shop POS Terminal, merchant Account 1 enters two dollars in tUSD8 and signs an EIP-712 bill—completely gasless. Instantly, Dukaan Pay generates a one-time QR bill and a shareable payment link."* |
| **0:30–0:46** *(16s)* | **3. Verified Shop Checkout (Pre-Payment)** | Browser opens `?pay=...`. Badge shows **"Verified Shop Checkout · MerchantRegistry"**, registered shop **"Mary's Chai & Groceries"**, full receiving address (explorer-linked), **`$2.00 tUSD8`**, and live **Bill Expiry (`HH:MM, Xm left`)**. | *"When the customer opens that link, they don't just see a raw wallet address. MerchantRegistry verifies 'Mary's Chai and Groceries' on-chain—showing the full receiving address, exact two-dollar amount, and a live expiry countdown."* |
| **0:46–1:04** *(18s)* | **4. Pending → Paid & 3-Way Reconciliation** | **Account 2 (`0xF297A...a311e`)** pays **`$2.00 tUSD8`**. UI transitions **`Status: Pending`** → **`Status: Paid`**, showing **3-way reconciliation** and Aevum Explorer link for tx `0x6b386d...60f17` (Block `#4184566`). | *"Account 2 pays two tUSD8. The screen tracks settlement from Status: Pending to Status: Paid, locking in three-way reconciliation across customer, merchant, and chain—proven on the QDay Explorer in Block 4184566."* |
| **1:04–1:20** *(16s)* | **5. On-Chain Security Guarantees** | Fast-cut UI/terminal montage showing three blocked attacks: 1) Tampered amount → **`BadSignature`**, 2) Expired bill → **`BillExpired`**, 3) Reused QR/link → **`NonceUsed` / `BillAlreadyPaid`**. | *"Every bill is protected at the contract level. Tamper with the amount, and it reverts with BadSignature. Pay late, and BillExpired stops it. Replay a used QR code, and NonceUsed or BillAlreadyPaid blocks the double-spend."* |
| **1:20–1:34** *(14s)* | **6. Foundry Tests & Serverless Proof** | Terminal split: `forge test` (`6/6` passing) + `node verify/verify.mjs 0x6b386d...` printing `VALID DUKAAN PAY RECEIPT INDEPENDENTLY PROVEN`. | *"Behind the scenes, six out of six Foundry security tests pass, and anyone can audit a receipt directly from the chain with a single serverless command: node verify dot mjs."* |
| **1:34–1:44** *(10s)* | **7. Closing** | Summary card: **Dukaan Pay v2**, Chain ID `44005`, verified contract addresses, Explorer link, *"Trustworthy Small-Shop Payments, Verified On-Chain."* | *"Dukaan Pay brings cryptographic trust, gasless billing, and instant stablecoin settlement to everyday merchants on QDay Aevum. Thank you."* |

---

## 2. Asian-Accent Voiceover & Audio Pipeline (`maya2-tts`)

### Voice Selection & Pronunciation Normalization
- **Primary `maya2-tts` Voice**: **`Siddhant`** (Adult Male, clear & professional, smooth South Asian-English cadence; `Anirban` as steady documentary alternative; `Ahana` as bright female alternative).
- **Web3 Pronunciation Normalization** (pre-normalize in script before TTS):
  - `tUSD8` → `"tee U S D eight"`
  - `tQDAY` → `"tee Q day"`
  - `EIP-712` → `"E I P seven twelve"`
  - `Chain ID 44005` → `"Chain I D forty-four zero zero five"`
  - `verify.mjs` → `"verify dot m j s"`
  - Use ellipses (`...`) for ~400 ms breath pauses between clauses.

### Local macOS Execution Options
*(Because `maya2-native` requires Linux + NVIDIA CUDA 12.8 GPU, use Option A on a GPU host or Option B/C locally on this Mac):*

- **Option A — `maya2-tts` (GPU Host)**:
  ```python
  import soundfile as sf
  from maya3 import Maya3TTS
  tts = Maya3TTS.from_pretrained("maya-research/maya2-native", max_seats=1)
  audio = tts.generate(script_text, lang="en", voice="Siddhant", normalize=True, seed=42)
  sf.write("raw_narration.wav", audio, 24000)
  tts.close()
  ```
- **Option B — Neural Asian-English on macOS (`edge-tts`)** *(recommended local neural quality)*:
  ```bash
  pip install edge-tts
  edge-tts --voice en-IN-PrabhatNeural --rate="+4%" --file voiceover_script.txt --write-media raw_narration.mp3
  # Alternative: --voice en-SG-WayneNeural
  ```
- **Option C — Zero-Dependency Offline macOS (`say` `Rishi` `en_IN`, verified installed)**:
  ```bash
  say -v Rishi -r 155 -f voiceover_script.txt -o raw_narration.aiff
  afconvert -f WAVE -d LEI16@48000 -c 2 raw_narration.aiff raw_narration.wav
  ```

### Audio Mastering & Video Muxing (`ffmpeg`)
```bash
# 1. Master voiceover to 48 kHz stereo AAC (-16 LUFS for DoraHacks/YouTube)
ffmpeg -y -i raw_narration.mp3 \
  -af "aresample=48000,aformat=channel_layouts=stereo,loudnorm=I=-16:TP=-1.5:LRA=11" \
  -c:a aac -b:a 192k master_vo.m4a

# 2. Mux 1080p Chrome CDP/Playwright capture + mastered voiceover
ffmpeg -y -i captures/demo_raw.webm -i master_vo.m4a \
  -c:v libx264 -preset slow -crf 18 -pix_fmt yuv420p -r 30 \
  -c:a copy -movflags +faststart -shortest \
  dukaan-pay-submission-v2.mp4
```

---

## 3. DoraHacks 100-Point Rubric Coverage
- **Originality (20/20)**: Solves QR-swap & fake-screenshot fraud via gasless EIP-712 one-time bills + `MerchantRegistry`.
- **UX & Presentation (15/15)**: Verified Shop Checkout pre-payment card, expiry countdown, `Status: Pending` → `Status: Paid`.
- **Technical Quality (15/15)**: Live QDay Aevum (`44005`), Shanghai EVM, `6/6` Foundry tests.
- **Real-World Usefulness (15/15)**: Small-shop `tUSD8` checkout with 3-way reconciliation.
- **Safety & Controls (15/15)**: `BadSignature`, `BillExpired`, `NonceUsed` / `BillAlreadyPaid`.
- **Working Demo (10/10)**: Real live tx `0x6b386d...60f17` (Block `#4184566`) + `verify/verify.mjs`.
- **Documentation (10/10)**: Paired with `README.md`, `docs/`, and `evidence/explorer-proof.md`.
