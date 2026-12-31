// "새로운 기능"의 영어 글 (SPEC-021 AC-21). 버전 · 날짜 · 기능의 수와 차례가 notes.ts 의 한국어 글과 같다. 읽는 쪽은 notes.ts 를 부른다
import type { ReleaseNote } from './notes'

/** 새 버전부터 */
export const ENGLISH: readonly ReleaseNote[] = [
  {
    version: '0.7',
    name: 'Pod lifecycle and rollouts',
    date: '2026-12-31',
    lead: 'You can now watch pods start, become ready, and terminate inside the cluster. What happens along the way is recorded as Events, and you can roll out a new version of a Deployment to see what it does to the service.',
    features: [
      {
        title: 'Five pod states',
        text: 'Pods now show five states: Pending, ContainerCreating, Running 0/1, Running 1/1, and Terminating. A pod whose container has started but has not passed its readiness probe (Running 0/1) receives no requests, and a deleted pod (Terminating) keeps its place on the node until it is gone. In the cluster view and inside the cluster, the states differ by shape (hatching, an empty box, a dashed outline), so they read without color. The Service label in the diagram shows how many pods are receiving, as in "Service 6/8".',
      },
      {
        title: 'Pod lifecycle',
        text: 'The Deployment card has a new group, "Pod lifecycle". It sets Pod startup time (20 s), Readiness delay (10 s), and Termination time (5 s). A longer readiness delay means new pods take longer to start receiving requests; a longer termination time means nodes free up later after pods are scaled down.',
      },
      {
        title: 'Events',
        text: 'The Deployment, node, and cluster cards have a new group, "Events". It lists what happened and when, newest first: the HPA raised replicas, the scheduler could not place a pod, Karpenter requested a node, the node became ready. The text is what kubectl shows (SuccessfulRescale, FailedScheduling, ScalingReplicaSet). Hover a line or move to it with the up and down arrow keys to see the full message and a one-line explanation. The node card now shows the node name that appears in Events.',
      },
      {
        title: 'Event markers on the graph',
        text: 'On the time axis of the graph panel (G), a small triangle marks each moment an event was recorded. Markers that include a Warning are red. Hover one to see what happened then; click it to select that cluster and open Events in its card.',
      },
      {
        title: 'Rollout',
        text: 'The Deployment card has a new group, "Rollout". Turn on the switch to schedule a start time, or press "Roll out now" while the test is running. A few new pods start, and as they become ready a few old pods are deleted, over and over; maxSurge and maxUnavailable (25% by default) set how many at a time. During a rollout, new-version pods carry a bold band and the card graph shades the rollout period. The block shows "Rolling out", unless it is near capacity or overloaded, which is shown first. When it ends, the card keeps how long it took, as in "Rollout took 1 min 5 s", and how many requests failed meanwhile, if any did.',
      },
      {
        title: 'Service during a rollout',
        text: 'This is the tenth example. An API server with 8 pods is rolled out at 1:00. Run as is, the pods receiving requests drop to 6 and requests overflow during the rollout. Set maxUnavailable to 0% and run it again: nothing overflows, but the rollout takes longer.',
      },
      {
        title: 'Four new Learn articles',
        text: '"Pod lifecycle", "Readiness probe", "Events", and "Rolling update" bring the total to 31. They open from the buttons on the group headers and next to the fields in the card.',
      },
    ],
    also: 'Documents made in earlier versions open as before with the same results (Readiness delay and Termination time open as 0 s). Examples and newly added Deployments use the new defaults, so nodes free up about 5 s later when pods scale down. "Pod startup time" moved from the "Pod scaling" group to "Pod lifecycle". Files exported from v0.7 do not open in earlier versions. Events are not saved: they are cleared by "Restart" or a reload.',
  },
  {
    version: '0.6',
    name: 'In English',
    date: '2026-12-29',
    lead: 'The app now opens in Korean or English. It follows your browser\'s language at first, and a button in the palette switches the language while everything on screen stays as it is.',
    features: [
      {
        title: 'Language button',
        text: 'There is a new button above the "?" button in the palette. It shows the language you can switch to: "EN" on the Korean screen, and the Korean label on the English screen. Pressing it changes the text in place, without reloading. A running load test keeps going, and your selection, open cards, and view stay as they were. On narrow screens the button is in the row at the bottom left of the canvas.',
      },
      {
        title: 'Starting language',
        text: 'At first the app follows your browser\'s language: Korean if that is your first language, English otherwise. Once you pick a language, it is remembered in that browser and survives a reload. Add ?lang=en to the end of the address to make a link that opens in English.',
      },
      {
        title: 'The English screen',
        text: 'Everything on screen is in English: buttons, cards, notices, the sentences in the problem list, and the keyboard shortcut list. The wording uses the terms developers actually use, such as Bottleneck, Capacity, and Failover. Units are written the English way too, as in 500 req/s, 68 ms, and $0.50/hr.',
      },
      {
        title: 'Examples and names',
        text: 'The nine examples, the elements in them, and newly added elements are named in the language the app is open in. If you switch languages while viewing an untouched example, its names switch too. Names you typed yourself and the names in a document you have edited are left alone.',
      },
      {
        title: 'Learn and What\'s new in English',
        text: 'All 27 Learn articles and the notes in this window are available in English, back to v0.1. Kubernetes and AWS terms (Deployment, HPA, Route 53) are the same in both languages.',
      },
      {
        title: 'Long text',
        text: 'English wording is longer, so on the English screen the controls at the bottom and the summary at the top grow to fit their text. Text is cut with "…" only when the window is too narrow or a name is long; hover it or move to it with Tab to see the whole thing. Numbers are never cut.',
      },
    ],
    also: 'The Korean screen is the same as in the previous version, except that the kinds in the palette sit slightly closer together. Saved documents and exported files open in both v0.5 and v0.6. The language you pick is not stored in files; it stays in your browser.',
  },
  {
    version: '0.5',
    name: 'Multiple regions',
    date: '2026-12-28',
    lead: 'Run the same service in more than one region and use Route 53 to route users to a region. When a region goes down, see when the outage is detected and when failover completes.',
    features: [
      {
        title: 'Copy a region',
        text: 'Press the button next to a region\'s name and pick a region: its elements, connections, and cluster settings are recreated in the new region. You can have up to three of Seoul, Tokyo, N. Virginia, and Frankfurt. Click a region\'s name to open its card, where you can change or delete the region.',
      },
      {
        title: 'User location and latency between regions',
        text: 'The Users card now has a "Location" field (Korea, Japan, US East, Central Europe). Calling a distant region adds the round-trip time to the response time. Hover a connection that calls another region directly to see the value, such as "177 ms between regions".',
      },
      {
        title: 'Routing with Route 53',
        text: 'The eighth kind in the palette, "DNS" (number key 8), is Route 53. Place it between users and regions and pick a routing policy: Latency sends users to the region with the lowest latency, Weighted splits them by the ratio you set, and Failover sends everything to the primary region and moves to the secondary when it goes down. The card shows how much traffic each region is getting, along with its latency or share depending on the policy.',
      },
      {
        title: 'Region outages',
        text: 'Turn on "Outage" in a region\'s card and set when it starts and how long it lasts. A region in an outage has a red frame and dimmed blocks, and every request sent to it fails.',
      },
      {
        title: 'Health checks and failover',
        text: 'Under "Health check" in the Route 53 card, set the interval and the number of failures before a region is marked unhealthy. Until the outage is detected, the path to the dead region is red; once detected, it thins out and turns dashed as traffic fails over to the remaining region. The graph shades the outage period and keeps vertical lines for the moment of detection ("Marked unhealthy") and for "Failover complete". The region\'s card shows how many requests failed because of the outage.',
      },
      {
        title: 'Two examples',
        text: 'In "Service across two regions", switch between the three routing policies and see how the response time and the bottleneck change. In "Service that loses a region", Seoul goes down at 1 min and traffic has fully failed over to N. Virginia by 3 min 30 s. Shorten the health check interval to 10 s and run it again: about half as many requests fail.',
      },
      {
        title: 'Four Learn articles',
        text: 'Route 53, Routing policy, Health check, and Failover are new. They open straight from the Route 53 card and the region\'s card.',
      },
    ],
    also: 'A single-region architecture gives the same results as the previous version, and documents made in earlier versions open as they are. Files exported from v0.5 do not open in earlier versions. If nothing is overloaded during an outage, the summary shows "Region outage: Seoul" instead of "All healthy". The small graph in the controls at the bottom is slightly narrower.',
  },
  {
    version: '0.4',
    name: 'Like an architecture diagram',
    date: '2026-12-26',
    lead: 'The canvas fills the whole screen, and elements sit inside frames for the Region, VPC, and subnets. Read the amount of traffic from the thickness of each path, and step inside the cluster to see nodes and pods in 3D.',
    features: [
      {
        title: 'Full-screen canvas',
        text: 'On a wide screen the canvas takes the whole window, and everything else became four floating pieces on top of it (document, summary, palette, controls). Select an element and a card appears on the left showing its current values, graph, and settings in that order.',
      },
      {
        title: 'Region, VPC, and subnet frames',
        text: 'Elements sit inside frames for the public, private, and data subnets, the way AWS architecture diagrams are usually drawn. Users and the external API are outside the region, and SQS is outside the VPC. Hover a frame\'s name for a one-line explanation; Learn now has articles on Region, Availability Zone, VPC, and Subnet.',
      },
      {
        title: 'Snapping into place and "Auto layout"',
        text: 'Drop an element where it doesn\'t belong and it moves to the nearest place that fits. While you drag, the frame it will join and the spot it will move to are previewed. One press of "Auto layout", next to "Zoom to fit", turns a messy architecture into a diagram.',
      },
      {
        title: 'Path thickness and overflow',
        text: 'The thickness of a connection is the amount flowing through it. On the path into the bottleneck, the share that can\'t be accepted splits off as a red band, with a label such as "500 req/s · capacity 400" showing how much is overflowing.',
      },
      {
        title: 'Insert into a connection',
        text: 'Drag a kind from the palette onto a connection to insert it in between. Selecting a connection and pressing a number key works too. No need to delete the line and reconnect.',
      },
      {
        title: 'Change highlight',
        text: 'When you change the architecture or a setting, paths whose traffic changed keep their previous thickness as a dashed outline, and paths that changed a lot show before-and-after values such as "500 → 150 req/s", for 6 seconds. During that time the bar on each block also marks where it was before.',
      },
      {
        title: 'Enter the cluster',
        text: 'On a wide screen, press the arrow button on the cluster frame, or select a Deployment or the cluster and press E: the whole screen becomes the inside of the cluster. Nodes are slabs laid out over Availability Zones, and pods stack on them as boxes. Pods with nowhere to go float until a new node comes up, then settle onto it. Click a pod to open its Deployment\'s card, or a node to open that node\'s card.',
      },
    ],
    also: 'Blocks now show a single number, how full they are (for users, the amount sent); the other values appear on hover or when selected. The example layouts changed to diagram form. Documents made in earlier versions open as they are; if frames overlap, press "Auto layout".',
  },
  {
    version: '0.3',
    name: 'Like EKS',
    date: '2026-12-24',
    lead: 'Several servers share one cluster, and you can work through node sizes and cost the way you would on real EKS.',
    features: [
      {
        title: 'Several workloads in one cluster',
        text: 'EKS servers share the nodes of a single cluster. You can watch one workload hold the room while another\'s pods wait for a node.',
      },
      {
        title: 'Requests and instance type',
        text: 'Set requests.cpu and requests.memory for each Deployment, and choose the instance type of the cluster\'s nodes. The app tells you right away how many pods fit on a node and whether CPU or memory fills up first.',
      },
      {
        title: 'Per-node bars and Availability Zones',
        text: 'Each node in the cluster view shows bars for how full its CPU and memory are, and nodes are spread across three Availability Zones.',
      },
      {
        title: 'Cost',
        text: 'The top bar shows the hourly cost of the current architecture. Click it to see the cost of each element, how it was counted, and what it comes to per month. The figures are estimates from public AWS pricing for the Seoul Region.',
      },
      {
        title: 'Learn',
        text: 'Read what each element and Kubernetes term does and when to use it, inside the app. Open it with the "Learn" button in the palette or the I key; the explanation of the selected item also appears at the bottom of the settings panel.',
      },
      {
        title: 'Kubernetes terms as they are',
        text: 'The words on screen are now the ones Kubernetes uses: Deployment, replicas, Running, Pending. Hover a term for a one-line explanation.',
      },
      {
        title: 'Two new examples',
        text: '"API and worker sharing nodes" shows the worker filling the nodes while the API waits for room, and "Worker that runs out of memory first" shows nodes being added because of memory while CPU is still free. Both are ready to run.',
      },
    ],
    also: '"Pods per node" is gone; requests and instance type replace it. Documents made in earlier versions open as they are. Documents with two or more EKS servers now share nodes, so results may differ. Files exported from v0.3 do not open in earlier versions.',
  },
  {
    version: '0.2',
    name: 'Autoscaling',
    date: '2026-12-23',
    lead: 'See how far behind your servers fall when traffic suddenly surges.',
    features: [
      {
        title: 'Load profiles',
        text: 'Send traffic at a constant rate, as a ramp-up, a spike, in steps, or in a burst. Choose a test duration of 5 or 10 minutes.',
      },
      {
        title: 'Time graph',
        text: 'Incoming traffic, capacity, and response time are plotted over time. The scaling lag is shaded red.',
      },
      {
        title: 'Cluster view',
        text: 'Select EKS to see its nodes and the pods on them, including pods waiting because no node has room.',
      },
      {
        title: 'Scaling methods',
        text: 'Choose whether pods scale by utilization or by queue backlog, and whether nodes are provisioned by Karpenter or Cluster Autoscaler. Run again with "Restart" to compare side by side with the previous run.',
      },
      {
        title: 'Two new examples',
        text: '"Autoscaling API" shows servers scaling out to catch up when traffic quadruples, and "Worker that scales from zero" shows an idle worker waking up to drain the queue when work floods in. Both are ready to run.',
      },
      {
        title: 'Quick editing',
        text: 'Chain elements one after another with number keys, and select several at once to move, delete, or duplicate them. Press "?" to see every keyboard shortcut at a glance.',
      },
      {
        title: 'What\'s new',
        text: 'See what went into each version in this window.',
      },
    ],
    also: 'Files exported from v0.2 do not open in v0.1. Documents made in v0.1 open as they are. The key for selecting a block with the keyboard is Enter; Space now pauses.',
  },
  {
    version: '0.1',
    name: 'First version',
    date: '2026-12-22',
    lead: 'Place infrastructure elements, connect them, and raise the traffic to see what gives out first.',
    features: [
      {
        title: 'Place and connect',
        text: 'Put users, a load balancer, servers, a queue, a cache, a database, and an external API on the canvas and connect them with lines.',
      },
      {
        title: 'Run traffic',
        text: 'Raise the requests per second and requests flow as dots. The bottleneck and the elements that failed because of it look different.',
      },
      {
        title: 'Change settings',
        text: 'Change values such as the number of servers, service time, timeout, and retries, and the result changes immediately.',
      },
      {
        title: 'Speed',
        text: 'Run at 1×, 4×, or 16×, pause, or restart from the beginning.',
      },
      {
        title: 'Saving and examples',
        text: 'Your work is saved to the browser automatically. You can export it to a file and import it back, and start right away from three examples.',
      },
      {
        title: 'Undo',
        text: 'Undo and redo your edits one step at a time.',
      },
    ],
    also: null,
  },
]
