# System architecture

```mermaid
flowchart LR
  subgraph Browser
    S[Student browser<br/>exam page · watermark · Monaco<br/>MediaPipe on device (Phase 2)]
    T[Teacher browser<br/>Virtual Examination Hall<br/>monitoring panel]
    A[Admin / HOD browser]
  end
  subgraph "Server 1 — Main portal"
    N[Nginx + HTTPS]
    W[Next.js web app]
    API[Express API + Socket.IO<br/>auth · RBAC · exams · live room<br/>leaderboards · reports]
    R[(Redis<br/>BullMQ deadlines)]
    M[(MongoDB replica set)]
  end
  subgraph "Server 2 — Code runner"
    C[Compiler service] --> D[Throw-away Docker sandbox<br/>no network · CPU / memory / time limits<br/>uid 65534 · tmpfs]
    J[Judge0 (optional)]
  end
  subgraph "Server 3 — Camera (Phase 2)"
    V[Media signalling<br/>WebRTC P2P / SFU]
  end
  S & T & A --> N --> W
  N --> API
  API <--> M
  API <--> R
  API -- x-api-key --> C
  C -.-> J
  S <-. WebRTC video only when enabled .-> T
  S & T -- HMAC token --> V
```

* Every box marked Server 1/2/3 can run on one VPS (Docker Compose) and be moved to its own server later by changing only environment variables (`COMPILER_URL`, `MEDIA_URL`, `MONGODB_URI`, `REDIS_URL`).
* Student code never runs in the API process. Answer keys and hidden tests never leave the API before results are published.
* Real-time: one Socket.IO room per examination for staff, one per attempt for the student. Row updates are batched in the teacher's browser (200 ms) so large halls stay smooth.
