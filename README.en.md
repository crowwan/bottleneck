# bottleneck

[한국어](README.md) · **English**

A web playground where you place infrastructure elements, connect them, and send simulated traffic through them to see **what gives out first**.

**[Try it now → bottleneck-red.vercel.app](https://bottleneck-red.vercel.app/?lang=en)**

No install, no sign-up. It runs entirely in your browser, and what you make is saved only in that browser. It opens in English or Korean: it follows your browser's language at first, and a button in the palette switches it.

![An architecture diagram inside Region, VPC, and subnet frames. Traffic has spiked, the path into the API server is overflowing in red, and nodes are being added](docs/readme/en/hero.png)

41 seconds after traffic spiked to 600 req/s. The API server can only take 300, so the incoming path overflows in red while the cluster brings up two more nodes (`Nodes 1 +2`).

## Why

Questions like "can't we just add more pods?", "when does a node actually come up?", or "what does putting a queue here change?" don't stick when you only read about them. I built this to change values and see the answer right away, without standing up a real cluster. It is a tool I made to learn with.

## Try it in 30 seconds

1. Click the name at the top left and open the example **Autoscaling API**.
2. Set the speed to **16×** at the bottom and watch. Traffic spikes at the 1-minute mark.
3. Click the block that turned red and change `replicas`, or click the head of the cluster frame and change how nodes are scaled. The change shows before → after for a moment.
4. Press **Restart** to run it again and compare with the previous run.

## What you can see

### Flow and bottlenecks

- Place and connect eight kinds of elements: traffic source, load balancer, compute, queue, cache, database, external API, and DNS (Route 53)
- What you place becomes a diagram. Frames for the Region, VPC, public, private, and data subnets, and the cluster are drawn around your elements
- The thickness of a path is the amount flowing through it, and the share that can't be accepted overflows as a red band
- Calls are solid lines; enqueue and dequeue are dashed. You can watch timeouts and retries spread upstream
- The bottleneck is shown apart from the elements that failed because of it (cascading failures)

### Load testing

- Five load profiles: constant, ramp-up, spike, step, and burst
- The graph for the whole test (`G`) plots traffic and response time; select an element and its card shows its capacity and scaling lag
- Change a setting and run again: the previous run stays as a dashed line so you can compare

### Autoscaling and the EKS cluster

![Inside the cluster. Two nodes and their pods are drawn in 3D over Availability Zone bands, and four api pods float, waiting for a node](docs/readme/en/cluster.png)

- Pod scaling: by utilization (HPA) or by queue backlog (KEDA, down to zero)
- Node scaling: Karpenter or Cluster Autoscaler
- Several Deployments share the nodes of one cluster. `requests.cpu`, `requests.memory`, and the instance type decide how many pods fit on a node
- Press `E` on the cluster frame to go inside. Nodes and pods sit over three Availability Zone bands, and waiting pods (`Pending`) float with the reason written beside them

### Pod lifecycle, Events, and rollouts

![The API server selected during a rollout. Fewer pods are receiving, so the incoming path overflows, and the card graph shades the rollout period](docs/readme/en/rollout.png)

- Five pod states: `Pending`, `ContainerCreating`, `Running 0/1`, `Running 1/1`, and `Terminating`. A pod receives no requests until it passes its readiness probe, and a deleted pod keeps its place on the node until it is gone
- What happens in the cluster is recorded as Events. The text is what `kubectl` shows (`FailedScheduling`, `SuccessfulRescale`), and hovering a line explains it. Markers on the graph's time axis show when
- Roll out a new version of a Deployment. Change `maxSurge` and `maxUnavailable` to compare how many pods keep receiving during the rollout and how long it takes

### Multiple regions and outages

![A diagram with an outage in the Seoul Region. Seoul's frame is red, and the path from Route 53 to Seoul thins out as traffic fails over to N. Virginia](docs/readme/en/regions.png)

- Duplicate a region to run the same service in up to three. Depending on where users are, a distant region adds round-trip time to the response time
- Route 53 routes users to regions: latency, weighted, or failover routing
- Put a region into an outage: requests fail until the health check detects it, then traffic fails over to the remaining region. The graph marks when the outage was detected and when failover completed
- Change the health check interval and run again to compare how many requests fail

### Cost

![The cost breakdown, with hourly and monthly figures for each element](docs/readme/en/cost.png)

An estimate of what the current architecture costs per hour and per month, from public AWS pricing (Seoul Region, On-Demand). When nodes are added, the cost goes up with them.

### Learn

![The Learn window, explaining what an element does and when to use it](docs/readme/en/learn.png)

Read, inside the app, what 31 terms do and when to use them: elements, connections, Kubernetes, and networking. Where the app simplifies reality, it says so under "In this app".

### Editing

- Drag and drop, chain elements with number keys `1`–`8`, Shift + drag to select several, `⌘D` to duplicate
- Drop onto a connection to insert in between. **Auto layout** rearranges everything into diagram form
- 50 steps of undo, autosave, export and import as JSON
- Press `?` to see every keyboard shortcut

## Ten examples

| Example | What it shows |
|---|---|
| API server + DB | The simplest setup. The database fills up first |
| API with a cache | The cache cuts the load that reaches the database |
| Async jobs behind a queue | A slow external API, moved behind a queue |
| Autoscaling API | Under a surge, requests back up while it scales out |
| Worker that scales from zero | Wakes when work piles up, rests when the queue is drained |
| API and worker sharing nodes | Pods wait for a node because there is no room |
| Worker that runs out of memory first | CPU is free, but nodes are still added |
| Service across two regions | The routing policy changes the response time and the bottleneck |
| Service that loses a region | Requests are lost until the outage is detected and traffic fails over |
| Service during a rollout | Requests back up while fewer pods are ready |

## It is a simulation

- It never touches a real AWS account or cluster. Everything is computed in the browser
- The model is simple and advances in 0.05-second steps. Capacity, startup times, and autoscaling defaults come from official documentation, with the source noted next to each value (`src/sim/products.ts`, `methods.ts`, `instances.ts`, `prices.ts`)
- Cost is an estimate. Data transfer, storage, free tier, and discounts are not counted
- Latency between regions and failover times are estimates too. Pricing uses Seoul's rates for every region
- Do not use it as the basis for capacity planning or a quote. It is a tool for building intuition

## How it is built

- Vite + React 19 + TypeScript, with [React Flow](https://reactflow.dev) for the canvas. There is no server
- The simulation is pure TypeScript in `src/sim` and knows nothing about React or the browser
- Specs define the behavior. Each feature goes spec ([`docs/specs`](docs/specs)) → issue → PR, and every acceptance criterion in a spec has a test
- More to read (in Korean): [changelog](CHANGELOG.md) · [decision records](docs/decisions) · [design guidelines](docs/design.md) · [glossary](GLOSSARY.md)

## Development

Requires Node 24.

```bash
npm install
npx playwright install --only-shell chromium   # once, the browser for E2E

npm run dev        # dev server at http://localhost:7840
npm test           # unit and component tests
npm run test:e2e   # build, then check in a browser
npm run lint && npm run typecheck
```

## Next

The larger goal is to see an AWS Kubernetes environment (EKS) on screen, as close to the real thing as possible.

Next up: pod status and events, following incidents, and manifests.

## License

[MIT](LICENSE)
