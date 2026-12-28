# "새로운 기능"의 영어 글 (SPEC-021 AC-21)

`src/release/notes.ts` 의 한국어 글을 버전 · 묶음 · 차례 그대로 옮긴 것이다. 화면에 있는 말은 `GLOSSARY.md` "영어의 말"의 것을 쓴다. 코드로 옮긴 뒤에는 이 파일을 지운다(글은 코드에만 둔다).

창의 제목: What's new
새 버전 알림: `v0.5 has new features` · 단추 `View`

## 0.5 — Multiple regions (2026-12-28)

lead: Run the same service in more than one region and use Route 53 to route users to a region. When a region goes down, see when the outage is detected and when failover completes.

- **Copy a region** — Press the button next to a region's name and pick a region: its elements, connections, and cluster settings are recreated in the new region. You can have up to three of Seoul, Tokyo, N. Virginia, and Frankfurt. Click a region's name to open its card, where you can change or delete the region.
- **User location and latency between regions** — The Users card now has a "Location" field (Korea, Japan, US East, Central Europe). Calling a distant region adds the round-trip time to the response time. Hover a connection that calls another region directly to see the value, such as "177 ms between regions".
- **Routing with Route 53** — The eighth kind in the palette, "DNS" (number key 8), is Route 53. Place it between users and regions and pick a routing policy: Latency sends users to the region with the lowest latency, Weighted splits them by the ratio you set, and Failover sends everything to the primary region and moves to the secondary when it goes down. The card shows how much traffic each region is getting, along with its latency or share depending on the policy.
- **Region outages** — Turn on "Outage" in a region's card and set when it starts and how long it lasts. A region in an outage has a red frame and dimmed blocks, and every request sent to it fails.
- **Health checks and failover** — Under "Health check" in the Route 53 card, set the interval and the number of failures before a region is marked unhealthy. Until the outage is detected, the path to the dead region is red; once detected, it thins out and turns dashed as traffic fails over to the remaining region. The graph shades the outage period and keeps vertical lines for the moment of detection ("Marked unhealthy") and for "Failover complete". The region's card shows how many requests failed because of the outage.
- **Two examples** — In "Service across two regions", switch between the three routing policies and see how the response time and the bottleneck change. In "Service that loses a region", Seoul goes down at 1 min and traffic has fully failed over to N. Virginia by 3 min 30 s. Shorten the health check interval to 10 s and run it again: about half as many requests fail.
- **Four Learn articles** — Route 53, Routing policy, Health check, and Failover are new. They open straight from the Route 53 card and the region's card.

also: A single-region architecture gives the same results as the previous version, and documents made in earlier versions open as they are. Files exported from v0.5 do not open in earlier versions. If nothing is overloaded during an outage, the summary shows "Region outage Seoul" instead of "All healthy". The small graph in the controls at the bottom is slightly narrower.

## 0.4 — Like an architecture diagram (2026-12-26)

lead: The canvas fills the whole screen, and elements sit inside frames for the Region, VPC, and subnets. Read the amount of traffic from the thickness of each path, and step inside the cluster to see nodes and pods in 3D.

- **Full-screen canvas** — On a wide screen the canvas takes the whole window, and everything else became four floating pieces on top of it (document, summary, palette, controls). Select an element and a card appears on the left showing its current values, graph, and settings in that order.
- **Region, VPC, and subnet frames** — Elements sit inside frames for the public, private, and data subnets, the way AWS architecture diagrams are usually drawn. Users and the external API are outside the region, and SQS is outside the VPC. Hover a frame's name for a one-line explanation; Learn now has articles on Region, Availability Zone, VPC, and Subnet.
- **Snapping into place and "Auto layout"** — Drop an element where it doesn't belong and it moves to the nearest place that fits. While you drag, the frame it will join and the spot it will move to are previewed. One press of "Auto layout", next to "Zoom to fit", turns a messy architecture into a diagram.
- **Path thickness and overflow** — The thickness of a connection is the amount flowing through it. On the path into the bottleneck, the share that can't be accepted splits off as a red band, with a label such as "500 req/s · capacity 400" showing how much is overflowing.
- **Insert into a connection** — Drag a kind from the palette onto a connection to insert it in between. Selecting a connection and pressing a number key works too. No need to delete the line and reconnect.
- **Change highlight** — When you change the architecture or a setting, paths whose traffic changed keep their previous thickness as a dashed outline, and paths that changed a lot show before-and-after values such as "500 → 150 req/s", for 6 seconds. During that time the bar on each block also marks where it was before.
- **Enter the cluster** — On a wide screen, press the arrow button on the cluster frame, or select a Deployment or the cluster and press E: the whole screen becomes the inside of the cluster. Nodes are slabs laid out over Availability Zones, and pods stack on them as boxes. Pods with nowhere to go float until a new node comes up, then settle onto it. Click a pod to open its Deployment's card, or a node to open that node's card.

also: Blocks now show a single number, how full they are (for users, the amount sent); the other values appear on hover or when selected. The example layouts changed to diagram form. Documents made in earlier versions open as they are; if frames overlap, press "Auto layout".

## 0.3 — Like EKS (2026-12-24)

lead: Several servers share one cluster, and you can work through node sizes and cost the way you would on real EKS.

- **Several workloads in one cluster** — EKS servers share the nodes of a single cluster. You can watch one workload hold the room while another's pods wait for a node.
- **Requests and instance type** — Set `requests.cpu` and `requests.memory` for each Deployment, and choose the instance type of the cluster's nodes. The app tells you right away how many pods fit on a node and whether CPU or memory fills up first.
- **Per-node bars and Availability Zones** — Each node in the cluster view shows bars for how full its CPU and memory are, and nodes are spread across three Availability Zones.
- **Cost** — The top bar shows the hourly cost of the current architecture. Click it to see the cost of each element, how it was counted, and what it comes to per month. The figures are estimates from public AWS pricing for the Seoul Region.
- **Learn** — Read what each element and Kubernetes term does and when to use it, inside the app. Open it with the "Learn" button in the palette or the I key; the explanation of the selected item also appears at the bottom of the settings panel.
- **Kubernetes terms as they are** — The words on screen are now the ones Kubernetes uses: Deployment, replicas, Running, Pending. Hover a term for a one-line explanation.
- **Two new examples** — "API and worker sharing nodes" shows the worker filling the nodes while the API waits for room, and "Worker that runs out of memory first" shows nodes being added because of memory while CPU is still free. Both are ready to run.

also: "Pods per node" is gone; requests and instance type replace it. Documents made in earlier versions open as they are. Documents with two or more EKS servers now share nodes, so results may differ. Files exported from v0.3 do not open in earlier versions.

## 0.2 — Autoscaling (2026-12-23)

lead: See how far behind your servers fall when traffic suddenly surges.

- **Load profiles** — Send traffic at a constant rate, as a ramp-up, a spike, in steps, or in a burst. Choose a test duration of 5 or 10 minutes.
- **Time graph** — Incoming traffic, capacity, and response time are plotted over time. The scaling lag is shaded red.
- **Cluster view** — Select EKS to see its nodes and the pods on them, including pods waiting because no node has room.
- **Scaling methods** — Choose whether pods scale by utilization or by queue backlog, and whether nodes are provisioned by Karpenter or Cluster Autoscaler. Run again with "Restart" to compare side by side with the previous run.
- **Two new examples** — "Autoscaling API" shows servers scaling out to catch up when traffic quadruples, and "Worker that scales from zero" shows an idle worker waking up to drain the queue when work floods in. Both are ready to run.
- **Quick editing** — Chain elements one after another with number keys, and select several at once to move, delete, or duplicate them. Press "?" to see every keyboard shortcut at a glance.
- **What's new** — See what went into each version in this window.

also: Files exported from v0.2 do not open in v0.1. Documents made in v0.1 open as they are. The key for selecting a block with the keyboard is Enter; Space now pauses.

## 0.1 — First version (2026-12-22)

lead: Place infrastructure elements, connect them, and raise the traffic to see what gives out first.

- **Place and connect** — Put users, a load balancer, servers, a queue, a cache, a database, and an external API on the canvas and connect them with lines.
- **Run traffic** — Raise the requests per second and requests flow as dots. The bottleneck and the elements that failed because of it look different.
- **Change settings** — Change values such as the number of servers, service time, timeout, and retries, and the result changes immediately.
- **Speed** — Run at 1×, 4×, or 16×, pause, or restart from the beginning.
- **Saving and examples** — Your work is saved to the browser automatically. You can export it to a file and import it back, and start right away from three examples.
- **Undo** — Undo and redo your edits one step at a time.

also: (없음)

## 예시의 영어 이름 (이 글과 `src/sim/examples.ts` 가 같이 쓴다)

| id | 한국어 | 영어 |
|---|---|---|
| (첫째) | API 서버 + DB | API server + DB |
| (둘째) | 캐시를 둔 API | API with a cache |
| (기준) | 큐로 나눈 비동기 작업 | Async jobs behind a queue |
| (넷째) | 자동 확장하는 API | Autoscaling API |
| idleWorker | 쉬다가 깨어나는 워커 | Worker that scales from zero |
| (여섯째) | 노드를 나눠 쓰는 API 와 워커 | API and worker sharing nodes |
| memoryWorker | 메모리가 먼저 차는 워커 | Worker that runs out of memory first |
| twoRegions | 두 리전에 나눈 서비스 | Service across two regions |
| regionOutage | 리전 하나가 죽는 서비스 | Service that loses a region |

리전의 영어 이름: Seoul · Tokyo · N. Virginia · Frankfurt (AWS 의 이름 그대로). 위치: Korea · Japan · US East · Central Europe.
