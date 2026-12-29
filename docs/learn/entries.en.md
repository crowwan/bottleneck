# 알아보기 원고 — 영어

`entries.md`(한국어)를 옮긴 영어 원고다(SPEC-021). 항목 31개의 차례 · id · 칸이 한국어 원고와 같다. **글을 고칠 때는 두 원고를 같이 고친다.**

- 항목 하나는 `## 이름` 으로 시작하고, 칸은 `- 칸 이름: 글` 한 줄이다. 칸의 이름은 한국어 원고의 차례대로 `Alias`(곁이름) · `Summary`(한 줄) · `What it does`(역할) · `When to use it`(언제 쓰나) · `Watch out for`(주의할 점) · `In this app`(이 앱에서는) · `Related`(이어진 항목) · `Docs`(공식 문서)다.
- `Related` 는 이 원고의 항목 이름을 `, ` 로 나열한다.
- 묶음 머리(`# Elements` 등)와 이 머리말은 글이 아니다.
- 용어는 SPEC-021 "영어의 말"과 영어 공식 문서의 것을 쓴다. 공식 문서와 견준 기록은 `docs/learn/check.md`.

# Elements

## Users

- id: user
- Alias: Traffic source
- Summary: Where traffic enters
- What it does: Sets how many requests arrive from outside the system and how that volume changes over time. Whether an architecture holds depends not only on the peak but on how fast traffic climbs to it. Autoscaling lags by its check interval plus the time pods and nodes take to start, so the same peak can be survived when it ramps up slowly and missed when it arrives all at once.
- When to use it: When designing a load test, decide the shape of real traffic first. A constant load shows capacity, a ramp-up shows where things start to break, a spike shows the gap before scaling catches up, and a burst shows whether request queues and message queues hold as buffers.
- Watch out for: Real users retry on failure and leave when things are slow. So after a failure, traffic no longer follows the planned profile, and overlapping retries make it larger than it started. Run load tests against the whole path rather than a part of it, in a production-like setup, or the bottleneck stays hidden.
- In this app: Sends exactly the volume given by requests per second (the peak) and one of five load profiles (Constant · Ramp-up · Spike · Step · Burst). Both are changed in the controls at the bottom of the screen. The volume sent does not change when responses are slow or fail. All requests are treated as the same size and type.
- Related: Load balancer · ALB, Call, HPA
- Docs: [Distributed Load Testing on AWS](https://docs.aws.amazon.com/solutions/latest/distributed-load-testing-on-aws/solution-overview.html)

## Load balancer · ALB

- id: loadBalancer
- Alias: Load balancer
- Summary: Distributes requests across the servers behind it
- What it does: Provides a single address for clients, picks a target group with listener rules, and distributes requests across the targets in it (instances, IP addresses, Lambda functions). An ALB is a layer 7 load balancer that reads HTTP, so rules can match on path, host, and headers. It sends traffic only to targets that pass health checks.
- When to use it: When several copies of a server sit behind one address. When servers are added, removed, or replaced and clients should not notice. On EKS, creating an Ingress makes the AWS Load Balancer Controller create an ALB, and with target type ip, pods are registered directly as targets.
- Watch out for: The default routing algorithm is round robin, so when request durations vary widely, load differs from target to target (it can be changed to least outstanding requests). The idle timeout defaults to 60 seconds, and a deregistered target keeps finishing in-flight requests for 300 seconds by default. A target group with no registered targets returns 503. The ALB itself scales its capacity with traffic, so for a surge you know about in advance, reserve capacity (LCU reservation).
- In this app: Has only a rate limit per second, and requests above it are rejected immediately. A real ALB has no published fixed limit, so this value is arbitrary. With several downstream elements, traffic is split by the ratio set on each connection. Health checks, the time to register and deregister targets, and connection counts are not modeled.
- Related: Users, Service, Deployment, Call
- Docs: [What is an Application Load Balancer?](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/introduction.html)

## EKS

- id: eks
- Alias: Cluster · frame on the canvas
- Summary: A Kubernetes cluster operated by AWS
- What it does: AWS runs the control plane (the part that schedules workloads and stores cluster state), and you own the workloads and the nodes. Nodes are EC2 instances launched by managed node groups or Karpenter, and with EKS Auto Mode AWS manages the nodes too.
- When to use it: When there are many container workloads and you want to handle deployment, scaling, and networking in one place as Kubernetes objects. Workloads share nodes, so resources can be packed tightly. For a few functions or one or two services, Lambda leaves less to operate.
- Watch out for: Because nodes are shared, one workload taking up room leaves another workload's pods waiting in Pending. Scaling has two layers: the pod count (HPA · KEDA) grows first, and when room runs out the node count (Cluster Autoscaler · Karpenter) follows. Each pod gets its own IP address, so the cap on pods per node (maxPods) comes from the number of network interfaces and IP addresses the instance type supports.
- In this app: There is one cluster per Region, and every Deployment in that Region shares its nodes. One instance type is chosen for the cluster, so all nodes are that type, and it determines the CPU and memory a node can offer (allocatable) and the pod cap. The three Availability Zones are for display only: nodes are assigned to them in numeric order, and pods are not placed by zone. There are no namespaces, multiple node groups, or control plane limits.
- Related: Deployment, Node, Karpenter, Cluster Autoscaler
- Docs: [What is Amazon EKS?](https://docs.aws.amazon.com/eks/latest/userguide/what-is-eks.html)

## Lambda

- id: lambda
- Alias: Compute · Lambda
- Summary: Runs a function for each request
- What it does: When a request arrives, one execution environment handles that one request. The number of requests being handled at the same moment is the concurrency, and as requests grow Lambda creates more execution environments. You do not manage servers or scaling directly.
- When to use it: Work with spiky traffic or almost none most of the time, and work that reacts to queues or events. Nothing runs while it is unused. A single invocation has a time limit (1,800 seconds), so it does not fit work that takes longer, and for steadily high load compare the cost with keeping servers running.
- Watch out for: The account concurrency limit defaults to 1,000 per Region and is shared by the functions in that Region. Hitting the limit, or exceeding the scaling rate (1,000 execution environments every 10 seconds per function), throttles requests with 429. A new execution environment goes through initialization (cold start), so that request is slow, and provisioned concurrency keeps environments initialized ahead of time. As concurrency grows, so do connections to the database behind it.
- In this app: Concurrency is the count behind capacity (count 1,000 × concurrency 1), and requests over it wait in the request queue and then time out. There are no throttle responses (429), cold starts, or scaling rate limit. There are no autoscaling settings either: up to the limit, capacity is treated as always ready.
- Related: Queue · SQS, EKS, DB · RDS, Enqueue and dequeue
- Docs: [Understanding Lambda function scaling](https://docs.aws.amazon.com/lambda/latest/dg/lambda-concurrency.html)

## Queue · SQS

- id: queue
- Alias: Queue
- Summary: A buffer that holds messages between the producer and the consumer
- What it does: The producer puts a message in and returns right away, and the consumer (a worker) takes messages out at its own pace. The speed and failures of one side do not spread straight to the other. A received message stays in the queue until the worker finishes processing and deletes it.
- When to use it: Work that takes too long to keep a response waiting (video transcoding, sending email, AI calls). Traffic that momentarily exceeds capacity. Requests that must not be lost when the backend is briefly down.
- Watch out for: If messages keep arriving faster than they are taken out, wait time grows without bound: a queue defers the overflow but does not add capacity. Standard queues are at-least-once, so the same message can arrive twice and processing must be idempotent, and order is kept only in FIFO queues. A received message is hidden from other workers for the visibility timeout (30 seconds by default) and becomes visible again if it is not deleted in that time, so processing that takes longer does the same work twice. Move messages that keep failing to a dead-letter queue.
- In this app: Only the backlog and the wait time (backlog ÷ dequeue rate) are modeled. Work that fails after being dequeued stays in the queue and can be dequeued again on the next step. There is no duplicate delivery, visibility timeout, dead-letter queue, or message retention period (4 days by default).
- Related: Enqueue and dequeue, Lambda, KEDA, Deployment
- Docs: [What is Amazon Simple Queue Service?](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/welcome.html)

## Cache · ElastiCache

- id: cache
- Alias: Cache
- Summary: Keeps frequently read values in memory
- What it does: Keeps results read from the database in memory and answers the same read without going to the database. A value found in the cache is a hit, one not found is a miss, and only missed reads go to the database. ElastiCache offers the Valkey, Redis OSS, and Memcached engines as a managed service.
- When to use it: Workloads with far more reads than writes that read the same values repeatedly (product details, profiles, settings). Data that may be slightly stale. When you want to take read load off the database to raise overall capacity: at a 70% hit rate the database receives only 30% of reads.
- Watch out for: With lazy loading (on a miss, read from the database and write to the cache), the cache keeps the old value when the database changes, which write-through or a TTL reduces. When the cache is empty (restart, node replacement, mass expiry), every missed read lands on the database, and database capacity sized on the assumption of a cache does not hold. The hit rate is not a value you set but an outcome of key distribution and TTL.
- In this app: The hit rate is fixed at one value, and only misses flow to the database. Cache warm-up, TTL, memory limits and eviction, and the write path are not modeled.
- Related: DB · RDS, Call, Deployment
- Docs: [ElastiCache caching strategies](https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/Strategies.html)

## DB · RDS

- id: db
- Alias: DB · RDS small · medium · large
- Summary: A relational database
- What it does: A managed relational database. You use the engine (MySQL, PostgreSQL, MariaDB, and others) as is, and AWS handles backups, patching, and failure detection and recovery. Multi-AZ keeps a standby instance in another Availability Zone, and read replicas can spread reads.
- When to use it: Data that needs transactions and joins, and data where consistency matters. In most services it is the last stateful tier, which makes it the bottleneck that tends to remain after everything in front has been scaled.
- Watch out for: It cannot be scaled in tens of seconds like compute: changing the instance class involves downtime, and read replicas do not add write capacity. Concurrent connections are limited (the default max_connections is computed from the instance's memory), and as pods or Lambda in front scale out, connections grow with them and the database chokes first. Share connections with a connection pool or RDS Proxy.
- In this app: Capacity comes from concurrency and time per request (small 8 · medium 16 · large 32 are arbitrary values). Reads and writes are not distinguished, and there are no replicas, failover, connection limits, or locks. It does not scale automatically.
- Related: Cache · ElastiCache, Call, Lambda, Deployment
- Docs: [What is Amazon RDS?](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Welcome.html)

## External API

- id: externalApi
- Alias: External API · External AI API
- Summary: Calls to an outside service, and its limit
- What it does: The place where you call a service you do not operate (payments, email, AI models) over HTTP. The provider sets a limit (requests per minute, for example), and requests over it are not processed but rejected with 429 Too Many Requests. Limits are commonly implemented as a token bucket: tokens refill at a fixed rate and each request spends one.
- When to use it: When buying a capability that is hard to build yourself. In an architecture, treat it as fixed capacity you cannot raise: adding pods leaves this limit where it is. If more work than the limit can arrive, put a queue in front and use the number of workers to keep the call rate under the limit.
- Watch out for: Calling a slow API synchronously ties up one of the caller's concurrency slots for that long, so set a timeout and move long-running calls behind a queue. Resending rejected requests immediately only pushes further past the limit, so retry with increasing intervals (exponential backoff).
- In this app: Has only a per-minute limit and a time per request. The limit is applied at every moment as an even rate (per-minute limit ÷ 60), and anything over it is rejected immediately. There is no burst allowance, daily limit, cost, or provider-side outage.
- Related: Call, Queue · SQS, Enqueue and dequeue, Lambda
- Docs: [API Gateway request throttling](https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-request-throttling.html)

## Route 53

- id: route53
- Alias: DNS
- Summary: Resolves a name and sends users to a Region
- What it does: Route 53 is the AWS DNS service. It answers queries for a domain name with an IP address. An alias record points to an AWS resource such as a load balancer, and Route 53 answers with that resource's IP addresses. When several records share a name it picks one of them according to the routing policy. Requests do not pass through Route 53: the client connects straight to the address in the answer.
- When to use it: Use it when the same service runs in several Regions and you need to decide which Region each user goes to. It can send users to the Region with the lowest latency, split them by ratio, or shift them to another Region when one goes down. With a single Region it still connects the domain name to the load balancer.
- Watch out for: DNS answers are cached by resolvers and clients for the TTL. After an answer changes, those who already have it keep connecting to the old address until the TTL expires, and some resolvers do not honor the TTL. Alias records that point to an ELB have a fixed TTL of 60 seconds that cannot be changed.
- In this app: A block placed between users and Regions, outside the frames. It has no limit and no processing time and never fails, and the simulation treats each user as calling the element in the chosen Region directly. There is one record per Region, and there are three policies: Latency, Weighted, and Failover. Query cost and limits, and caches expiring at different times across resolvers, are not counted.
- Related: Routing policy, Health check, Failover, Region
- Docs: [What is Amazon Route 53?](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/Welcome.html)

# Connections

## Call

- id: call
- Alias: Connection · solid line
- Summary: A request that waits for the response
- What it does: A synchronous connection: the caller sends a request and waits until the response comes back. While it waits, one of the caller's concurrency slots is held. So when the downstream slows, each request upstream takes longer and upstream capacity drops with it.
- When to use it: Work where the next step needs the response: lookups, payment authorization, authentication. Work that does not need to return its result right away can be switched to enqueue and dequeue, which decouples it from the downstream's speed.
- Watch out for: Without a timeout, a downstream failure ties up every slot upstream and the failure spreads backward. Retries help with transient failures but add load under overload: with r retries the worst case is (r+1) times the load, and with several layers of calls it multiplies at each layer. Cap the number of retries, space them out with exponential backoff, and use them only for operations that give the same result when repeated (idempotent).
- In this app: Each connection has a ratio, a timeout (3 seconds by default), and retries (0 by default). A retry is computed as resent immediately with no wait, so with a downstream failure ratio of f the volume becomes 1 + f + … + f^r times. There is no backoff, jitter, or circuit breaker. Network latency within a Region is zero; only calls that cross Regions add the round-trip latency between them to the response time.
- Related: Enqueue and dequeue, External API, Load balancer · ALB, Service
- Docs: [Retry with backoff pattern — AWS Prescriptive Guidance](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/retry-backoff.html)

## Enqueue and dequeue

- id: enqueue
- Alias: Connection · dashed line
- Summary: A path through a queue that does not wait
- What it does: The producer puts a message on the queue (send) and does not wait for the result. The consumer receives it from the queue (receive), does the work, and deletes it when done (delete). The two sides need not be alive at the same time, and upstream response time stays the same when the downstream is slow.
- When to use it: Work whose result the user does not need to see right away (notifications, transcoding, aggregation, calls to slow external APIs). When you want to flatten incoming peaks so the downstream only has to keep up with the average rate. If a result is needed, you must build a way to look it up later or to notify separately.
- Watch out for: Failures do not come back to the caller, so the queue's backlog and the age of the oldest message need their own monitoring. If a worker dies before deleting, the message reappears after the visibility timeout and the same work can run twice, so processing must be idempotent. Use long polling (up to 20 seconds) on receive to cut empty responses.
- In this app: Enqueue adds the volume the upstream element processed × the ratio to the queue, and dequeue lets a worker first do the work it received by call, then take as much as its remaining capacity allows. Timeout and retries are not used on this connection. Failures and delay of the enqueue itself, receive batch size, and polling interval are not modeled.
- Related: Queue · SQS, Call, KEDA, Lambda
- Docs: [Amazon SQS visibility timeout](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html)

# Kubernetes

## Deployment

- id: deployment
- Alias: EKS compute
- Summary: An object that declares how many copies of a pod to keep running
- What it does: You write replicas, and the controller, through a ReplicaSet, brings the actual pod count to that number. When a pod dies it creates a new one, and when the number changes it creates or removes pods. Changing the pod template (the image, for example) triggers a rolling update that moves to a new ReplicaSet a little at a time.
- When to use it: Servers that keep no state in the pod: API servers, and workers that take work off a queue. If each pod needs a stable name and disk, use a StatefulSet, and for one pod per node, a DaemonSet.
- Watch out for: A pod is placed only where a node has room for the CPU and memory it requests (requests). With no room it waits in Pending until nodes are added. Even once placed, it receives traffic only after pulling its image and becoming ready (readiness), so there is a gap between raising replicas and capacity going up. During a rolling update, by default up to 25% of the desired count may be missing (maxUnavailable) or extra (maxSurge).
- In this app: One pod's capacity is concurrency per pod ÷ time per request, and requests (requests.cpu · requests.memory) only determine the room taken on a node: raising the CPU request does not change capacity. There are no limits. Starting, becoming ready, and terminating are three values (Pod lifecycle). Moving to a new version is started from the "Rollout" group (Rolling update). Pod crashes and restarts, and readiness failures of a pod that was ready are not modeled.
- Related: Pod, Service, HPA, Pending
- Docs: [Kubernetes — Deployments](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/)

## Pod

- id: pod
- Alias: Small square in the cluster view
- Summary: The smallest unit that runs containers
- What it does: The smallest deployable unit that Kubernetes creates and manages. One or more containers share network and storage and are always placed together on the same node. Each pod gets its own IP address.
- When to use it: Creating pods directly is rare: workload objects such as Deployment stamp them out from a template. Putting several containers in one pod is for things that cannot be separated (sidecars such as proxies and log collectors), and anything that must scale independently goes in its own pod.
- Watch out for: Treat a pod as something that can disappear at any time: when a node is removed or replaced, it is recreated on another node as a new pod with a new IP address. So keep state out of the pod and reach it through a Service. Even with phase Running, a pod receives traffic only once its containers are Ready. Requests determine where the pod fits and differ from actual usage.
- In this app: A pod has five states: Pending (no room to be placed), ContainerCreating (placed and starting), Running 0/1 (started but not ready), Running 1/1 (ready, counted in capacity), and Terminating (being deleted). All pods of a Deployment have the same requests. Crashes and restarts, eviction, and multiple containers are not modeled.
- Related: Deployment, Node, Pending, Pod lifecycle
- Docs: [Kubernetes — Pods](https://kubernetes.io/docs/concepts/workloads/pods/)

## Node

- id: node
- Alias: Box in the cluster view
- Summary: A server that pods are placed on (an EC2 instance on EKS)
- What it does: The machine that actually runs pods (virtual or physical). The kubelet on the node starts the containers of the pods assigned to it and reports status to the control plane. Each node has an amount of CPU and memory it can give to pods, and the scheduler keeps the sum of the placed pods' requests within it.
- When to use it: The number and size of nodes is a trade-off between cost and headroom. A few large nodes pack tightly but lose more when one goes away, and many small nodes are the reverse. How much free room you normally keep decides how fast a sudden scale-out goes: with free room pods are placed immediately, and without it they wait for a node to start.
- Watch out for: Starting a node (instance launch, joining the cluster, pulling images) takes longer than starting a pod, so node scaling runs a beat behind pod scaling. Even when actual usage is low, the scheduler places nothing more once the sum of requests is full. Even with CPU and memory to spare, nothing more is placed once the pod count reaches maxPods. The default EKS calculation is number of network interfaces × (IPv4 addresses per interface − 1) + 2.
- In this app: Every node is the instance type chosen for the cluster. A pod is placed only while the sum of placed pods' requests stays within allocatable CPU and memory and the pod count is under the cap. Allocatable is computed from that type's vCPU and memory minus the kubelet's share (kube-reserved) and the 100Mi eviction threshold. Memory held by the kernel and the requests of DaemonSets (aws-node, kube-proxy, and so on) are not subtracted, so it is slightly more generous than a real node. Node failure and replacement are not modeled.
- Related: Pod, Pending, Karpenter, Cluster Autoscaler
- Docs: [Kubernetes — Nodes](https://kubernetes.io/docs/concepts/architecture/nodes/)

## Service

- id: service
- Alias: Connection label "Service N/M"
- Summary: A stable address in front of pods
- What it does: Puts an unchanging virtual IP (ClusterIP) and DNS name in front of a set of pods chosen by a label selector. Whenever pods change, the control plane updates EndpointSlices to keep the current list of pod IP addresses, and requests go to the endpoints among them that are ready.
- When to use it: Always, whenever something calls the pods: a pod's IP address changes each time it is recreated, so it cannot be called directly. To receive traffic from outside the cluster, put a load balancer in front with type LoadBalancer or an Ingress. A worker that only takes work off a queue is never called and needs no Service.
- Watch out for: An endpoint being ready means "it can accept requests (serving) and is not shutting down (terminating)". When a pod is deleted its endpoint becomes terminating and drops out of the targets, and the containers exit within the termination grace period (30 seconds by default), which is the time in-flight requests have to finish. A Service only distributes requests and does not look at how busy each pod is.
- In this app: Appears only as "Service N/M" (ready pods / replicas) at the end of calls coming into a Deployment. Incoming volume is split evenly across ready (Running 1/1) pods, and Terminating pods receive nothing and are not counted. ClusterIP, DNS, and ports, Service types, and per-pod load differences are not modeled.
- Related: Deployment, Pod, Load balancer · ALB, Call
- Docs: [Kubernetes — Service](https://kubernetes.io/docs/concepts/services-networking/service/)

## HPA

- id: hpa
- Alias: Pod scaling · by utilization
- Summary: A controller that changes a Deployment's replicas based on metrics
- What it does: Every period (15 seconds by default) it reads metrics, computes desired replicas = ceil(current replicas × current value ÷ target value), and updates replicas. If that ratio is within 10% of 1 it leaves things alone (tolerance). Besides resource metrics such as CPU utilization, it can use custom and external metrics.
- When to use it: Servers whose load is proportional to CPU utilization or request count. Services whose traffic rises and falls over time and whose pods start within tens of seconds. For workers that should scale on the amount of queued work, KEDA fits.
- Watch out for: Added pods do work only after they are placed and started, and in between, capacity falls behind. On scale-up, by default it adds at most the larger of 100% of the current count and 4 pods every 15 seconds. On scale-down it follows the highest recommendation of the past 300 seconds and shrinks slowly (stabilization window). Resource metrics such as CPU can only be measured on running pods, so it cannot scale to zero on them: minReplicas 0 works only with object and external metrics (beta as of Kubernetes v1.37).
- In this app: The only metric is utilization (incoming volume ÷ capacity), and each check looks only at the previous step's value (no averaging over the period). Desired replicas is computed from ready (Running 1/1) pods, and pods that are starting, not ready, or Pending count as already created. Terminating pods are not counted. minReplicas must be at least 1.
- Related: Deployment, KEDA, Pending, Karpenter
- Docs: [Kubernetes — Horizontal Pod Autoscaling](https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/)

## KEDA

- id: keda
- Alias: Pod scaling · by queue backlog
- Summary: Scales pods on events such as queue length, down to zero and back
- What it does: A component that scales workloads by reading outside metrics such as the number of messages in a queue. It does not replace the HPA but works with it: the KEDA operator decides between 0 and 1, and from 1 up the HPA computes from the external metrics KEDA serves. A ScaledObject names the target and the triggers (SQS, Kafka, and others).
- When to use it: Workers that take work off a queue, where the amount of queued work says how many pods are needed more directly than utilization does. Workloads you want scaled to zero when there is no work. API servers that must answer immediately are a poor fit for scale to zero, because no pod can respond while waking from zero.
- Watch out for: At zero, metrics are checked every pollingInterval (30 seconds by default), so the first message waits that period plus the time for a pod and node to start. It scales to zero only after cooldownPeriod (300 seconds by default) has passed since work was last present. If maxReplicaCount (100 by default) is not matched to downstream limits (database connections, external API limits), workers scale out and take the downstream down. CPU and memory triggers cannot scale to zero.
- In this app: The only metric is the backlog in the queue this Deployment dequeues from and in its own request queue, plus in-flight requests. Desired replicas is ceil(that count ÷ target per pod), and the wake interval from zero and the check interval from 1 up are set separately. Multiple triggers, metric query failures, and ScaledJob are not modeled.
- Related: HPA, Queue · SQS, Enqueue and dequeue, Deployment
- Docs: [KEDA — Concepts](https://keda.sh/docs/latest/concepts/)

## Cluster Autoscaler

- id: clusterAutoscaler
- Alias: Node scaling · Cluster Autoscaler
- Summary: Grows and shrinks the number of nodes in node groups
- What it does: Every period (10 seconds by default) it looks for pods the scheduler could not place, simulates for each node group "would this pod fit if a node were added", and raises the desired size of a group where it would. On AWS a node group is an EC2 Auto Scaling group, and it is that group that actually launches instances. It does not look at CPU utilization: what it looks at is unschedulable pods and requests.
- When to use it: When node size and type are fixed ahead of time in node groups and you only want to adjust the count within them. It goes with managed node groups. When workloads each need different instances, node groups multiply and become hard to manage, and at that point Karpenter fits.
- Watch out for: Nodes in one node group must be identical for scheduling (labels, taints, resources), because the simulation uses the group's first instance type. On scale-down it removes a node whose sum of requests is under 50% of node capacity once it has been unneeded for 10 minutes straight. For 10 minutes after adding a node it does not consider scale-down.
- In this app: When a Pending pod appears, it requests as many nodes as needed after the provisioning delay (10 seconds by default), and they become usable after the node startup time (an estimate of 180 seconds). An empty node is removed after the empty-node delay (600 seconds by default). There is one node group, and there is no draining of nodes by moving pods and no utilization threshold: a node is removed only when empty.
- Related: Karpenter, Node, Pending, EKS
- Docs: [EKS Best Practices — Cluster Autoscaler](https://docs.aws.amazon.com/eks/latest/best-practices/cas.html)

## Karpenter

- id: karpenter
- Alias: Node scaling · Karpenter
- Summary: Sees Pending pods and launches fitting nodes right away
- What it does: Watches for pods the scheduler has marked unschedulable, gathers their requests and scheduling constraints (nodeSelector, affinity, tolerations, topology spread), and creates nodes that fit them directly. It does not go through node groups and chooses within the range written in a NodePool (instance types, zones, Spot or On-Demand). Nodes that are no longer needed are drained and removed.
- When to use it: When workloads vary so much in size and requirements that creating node groups one by one is impractical. When you want an instance sized for the pods chosen each time. When you want to cut cost by packing pods onto a cheaper set of nodes (consolidation).
- Watch out for: It batches pending pods and computes once: the batch closes when no new pending pod arrives for 1 second, and at 10 seconds even if they keep coming. Consolidation is on by default (WhenEmptyOrUnderutilized) and moves running pods to other nodes, so protect pods that must not be interrupted with a PodDisruptionBudget or `karpenter.sh/do-not-disrupt`. Once a NodePool's limits are reached it creates no more nodes and pods stay Pending.
- In this app: When a Pending pod appears, it requests nodes after the provisioning delay (1 second by default), and they become usable after the node startup time (an estimate of 60 seconds). Nodes are the single instance type chosen for the cluster, so no instance is picked to fit the pods. Only empty nodes are removed (after 0 seconds by default), and consolidation by moving pods and Spot interruptions are not modeled. The node maximum stands in for limits.
- Related: Cluster Autoscaler, Pending, Node, EKS
- Docs: [Karpenter — Concepts](https://karpenter.sh/docs/concepts/)

## Pending

- id: pending
- Alias: Orange dashed outline in the cluster view
- Summary: A pod that has been created but has no node to run on
- What it does: The state where a pod exists in the API but cannot run yet. For each pod the scheduler filters the nodes that meet its conditions (filtering), scores them (scoring), and binds the pod to one, and if no node qualifies the pod stays unassigned. The most common cause is that no node has room for its requests.
- When to use it: It is a signal you read, not something you choose. Pending that appears briefly and clears means node scaling is working: Cluster Autoscaler and Karpenter add nodes by watching exactly these pods. If it does not clear, nodes have hit their maximum or no node matching the conditions (nodeSelector, taints, zone) can be created.
- Watch out for: A Pending pod is not part of capacity, so even though replicas went up, the system can hold no more than before. The cause is written in the scheduler's message shown by `kubectl describe pod`. In terms of the Kubernetes phase, a pod is also Pending while pulling images after being placed on a node, so the PodScheduled condition tells an unplaced pod from a starting one.
- In this app: Pending is used with one meaning, no node to be placed on, and starting after placement is called ContainerCreating separately (the states after that are in Pod lifecycle). There is one cause too, lack of room: on any node the sum of CPU and memory requests would exceed allocatable or the pod cap would be hit, while a new node is still starting or the node maximum has been reached. Another Deployment taking the room is this same case. A pod whose requests exceed an empty node's allocatable does not trigger a new node and stays Pending.
- Related: Pod, Node, Karpenter, Cluster Autoscaler
- Docs: [Kubernetes — Scheduler](https://kubernetes.io/docs/concepts/scheduling-eviction/kube-scheduler/)

## Pod lifecycle

- id: podLifecycle
- Alias: Pod lifecycle
- Summary: The states a pod goes through from creation, to serving requests, to deletion
- What it does: When a pod is created the scheduler picks a node, the kubelet on that node pulls images and starts the containers, and once the readiness probe passes the pod receives requests from the Service. On deletion it does not vanish at once: it receives a TERM signal, finishes its work, and then exits. The STATUS column of `kubectl get pods` shows where in this process the pod is, and READY shows how many containers are ready.
- When to use it: It is something you read, not something you choose. When you add pods but capacity does not rise right away, or remove pods but the node does not empty, the state a pod is stuck in tells the cause: `Pending` means no node to be placed on, `ContainerCreating` means pulling images or starting containers, `0/1 Running` means waiting for the readiness probe, and `Terminating` means shutting down.
- Watch out for: The STATUS text is not the phase. There are only five phases, `Pending`, `Running`, `Succeeded`, `Failed`, and `Unknown`; a pod showing `ContainerCreating` still has phase `Pending`, and `Terminating` is shown for a pod with a `deletionTimestamp`. `Running` only means the containers are running, not that the pod is ready. A pod being deleted is killed if it has not exited within `terminationGracePeriodSeconds` (30 seconds by default), and it holds its room on the node until it is gone.
- In this app: There are five states: `Pending` (no node to be placed on), `ContainerCreating` (for the pod startup time), `Running 0/1` (for the readiness delay), `Running 1/1` (serving requests), and `Terminating` (for the termination time). Only `Running 1/1` pods receive requests, and a `Terminating` pod does not count toward replicas but still holds room on its node. Image pull time is part of the pod startup time, and there are no crash-looping pods (`CrashLoopBackOff`) or init containers.
- Related: Pod, Pending, Readiness probe, Service
- Docs: [Kubernetes — Pod Lifecycle](https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/)

## Readiness probe

- id: readinessProbe
- Alias: readinessProbe
- Summary: The kubelet periodically checks whether a container is ready to receive requests
- What it does: The kubelet checks the container periodically using the method in its readinessProbe (an HTTP request, a TCP connection, or a command). When the probe succeeds the pod becomes Ready and is listed as ready in the Service's endpoints; when failures continue it stops being Ready and requests no longer reach it. The container is not restarted: the probe only decides whether requests are sent.
- When to use it: Add one when the app needs time after the container starts before it can serve. A rolling update removes old pods only after new pods are Ready, so a readiness probe is what keeps it from swapping in pods that cannot serve yet. The defaults are `periodSeconds` 10, `timeoutSeconds` 1, `failureThreshold` 3, `successThreshold` 1, and `initialDelaySeconds` 0.
- Watch out for: Without a readinessProbe the pod is treated as Ready as soon as the container is running, so requests arrive even if the app cannot serve yet. With one, the pod is not Ready until the first check succeeds. It does a different job from a livenessProbe: a failing liveness probe restarts the container, while a failing readiness probe only stops the requests.
- In this app: It is folded into one value, the readiness delay: the time from the container starting to the first successful check. During it the pod is `Running 0/1` and receives no requests. Zero means there is no readiness probe. A pod that was Ready becoming not Ready again, the probe period and thresholds, and liveness and startup probes are not modeled.
- Related: Pod lifecycle, Service, Deployment, Rolling update
- Docs: [Kubernetes — Liveness, Readiness, and Startup Probes](https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/)

## Rolling update

- id: rollingUpdate
- Alias: RollingUpdate
- Summary: Starts new-version pods a few at a time and removes old ones a few at a time, replacing them without downtime
- What it does: When a Deployment's pod template changes, the controller creates a new ReplicaSet and repeatedly scales the new one up and the old one down. Two values set the pace: `maxSurge` is how many pods may exist above replicas, and `maxUnavailable` is how many pods may be not ready. Both default to 25%, and as percentages `maxSurge` rounds up while `maxUnavailable` rounds down.
- When to use it: It is the default strategy of a Deployment, so rollouts happen this way without choosing it. If capacity must not drop during a rollout, set `maxUnavailable` to 0 and leave room on the nodes for `maxSurge` pods. If room is tight and no extra pods can start, set `maxSurge` to 0 and accept capacity dropping by `maxUnavailable`. With 8 replicas and the defaults, pods grow to at most 10 and ready pods never drop below 6.
- Watch out for: The controller removes more old pods only after new pods are Ready. Without a readiness probe a pod is Ready the moment its container starts, so old pods are swapped for pods that cannot serve yet. Terminating pods are not counted, so during a rollout the pods actually on the nodes can exceed replicas + maxSurge. If new pods never become ready the rollout stays stuck, and passing `progressDeadlineSeconds` (600 seconds by default) only changes a condition; nothing is rolled back automatically.
- In this app: Start one from the Deployment's card, either by setting a start time or with "Roll out now". New-version pods have the same values as the old ones, so they always become ready: failed rollouts and rollbacks are not modeled. `maxSurge` and `maxUnavailable` are percentages only. If autoscaling changes replicas during a rollout, added pods are created as the new version and removed pods are taken from the old version (the real controller scales both ReplicaSets proportionally).
- Related: Deployment, Readiness probe, Pod lifecycle, Events
- Docs: [Kubernetes — Deployments](https://kubernetes.io/docs/concepts/workloads/controllers/deployment/#rolling-update-deployment)

## Events

- id: events
- Alias: Events in kubectl describe
- Summary: The record of what happened, written to objects by the cluster's components
- What it does: The scheduler, the kubelet, controllers, and autoscalers write an event to an object when they did something to it or could not. An event carries a type (`Normal` or `Warning`), a reason, and a message. The Events section at the bottom of `kubectl describe` and `kubectl get events` show them.
- When to use it: Use them to retrace the order of things when the current state alone does not explain the cause. For a Pending pod, the scheduler's `FailedScheduling` message says which resource was short on how many nodes. Why the pod count changed is in the HPA's `SuccessfulRescale` and the Deployment's `ScalingReplicaSet`, and why nodes appeared and disappeared is in the events from Karpenter or Cluster Autoscaler.
- Watch out for: Events do not last: the default of kube-apiserver's `--event-ttl` is one hour. A repeated event is not stored again; only its count and last timestamp are updated, which `kubectl describe` shows as `(x3 over 2m)`. Not everything that happens leaves one, either: there is no event for a pod becoming Ready. Message text varies a little between versions: `ScalingReplicaSet` changed from `to 8 from 4` to `from 4 to 8` in 1.32.
- In this app: The card of the selected Deployment, node, or cluster lists its Events, and the text follows the source of Kubernetes 1.38, Karpenter 1.16, Cluster Autoscaler 1.37, and KEDA 2.21. The time axis of the graph has a marker at each time events were recorded, and clicking one opens that cluster's Events. Pod, node, and ReplicaSet names are made up in the real shape. Identical events from the same step are grouped as "×N", each cluster keeps up to 200 lines, and they are not saved. Image pull events (`Pulling`, `Pulled`, `Created`) and ReplicaSet events are not emitted.
- Related: Pod lifecycle, Pending, HPA, Karpenter
- Docs: [Kubernetes — Debug Running Pods](https://kubernetes.io/docs/tasks/debug/debug-application/debug-running-pod/)

# Networking

## Region

- id: region
- Alias: Outermost frame
- Summary: A geographic area where AWS clusters data centers
- What it does: A Region is a geographically separate area, and each Region has three or more Availability Zones. Regions are isolated from one another, so most resources exist only in the Region where they were created and are not replicated to other Regions automatically. Limits (service quotas) are usually counted per Region too.
- When to use it: Choose a Region by distance to users (latency), where data must reside (regulation), whether the services and instance types you need are available there, and price. Use multiple Regions if the service must survive a whole Region going down or users are on several continents.
- Watch out for: With multiple Regions you must design how data is replicated between them and with what lag, and which Region traffic goes to, and data moving between Regions incurs transfer charges. The same service is priced differently by Region.
- In this app: There can be one to three Regions, with codes chosen from four: Seoul, Tokyo, N. Virginia, and Frankfurt. Round-trip latency is added to calls that cross Regions and to requests from users going to a distant Region. The values are medians of public measurements and vary in reality, and Region-to-Region values stand in for user-to-Region values. Users and external APIs are drawn outside Regions, and services that do not sit in a VPC, such as SQS, are drawn inside the Region frame and outside the VPC frame. Pricing uses Seoul On-Demand rates for every Region, and data replication and inter-Region transfer charges are not modeled.
- Related: Availability Zone, VPC, Queue · SQS
- Docs: [AWS Regions](https://docs.aws.amazon.com/global-infrastructure/latest/regions/aws-regions.html)

## Availability Zone

- id: availabilityZone
- Alias: 2a · 2b · 2c next to the VPC label
- Summary: A separate group of data centers within a Region
- What it does: An Availability Zone is a group of data centers set apart from the others within a Region, with separate power and networking so that a failure in one zone does not spread to another. A zone's code is the Region code plus a letter (ap-northeast-2a). Each zone also has an AZ ID that identifies its physical location (Seoul has apne2-az1 through apne2-az4).
- When to use it: To survive one zone going down, run the same thing in two or more zones. An ALB can be created only with subnets from at least two different zones, and RDS Multi-AZ keeps a standby instance in another zone. On EKS, spread nodes across zones and pods evenly across them (topology spread constraints).
- Watch out for: The remaining zones must be able to take all traffic when one is lost: spread evenly over three zones, that means keeping a third free in normal operation. Traffic between zones incurs transfer charges. For accounts created before November 2025, the physical location a zone code points to in older Regions can differ by account, so use AZ IDs to refer to the same zone across accounts.
- In this app: Each Region uses only three zones (in Seoul, 2a · 2b · 2c out of four). Nodes are assigned to zones in numeric order for display only, and the band under the cluster frame shows how many nodes are in each zone. Pods are not placed by zone, and the ALB, RDS, and cache are not split across zones. A zone going down and inter-zone transfer charges are not modeled.
- Related: Region, Subnet, Node
- Docs: [AWS Availability Zones](https://docs.aws.amazon.com/global-infrastructure/latest/regions/aws-availability-zones.html)

## VPC

- id: vpc
- Alias: Solid-line frame
- Summary: An isolated virtual network used only by your account
- What it does: A VPC (Virtual Private Cloud) is a logically isolated virtual network created in one Region. You create it with an IP address range (an IPv4 CIDR block between /16 and /28) and divide it into subnets. Route tables, gateways, and security groups determine what can communicate with what.
- When to use it: Resources with network interfaces, such as EC2 instances, EKS nodes and pods, RDS, and ElastiCache, are placed inside a VPC. Split VPCs when environments (production, development) or systems must be separated at the network level. Services such as SQS sit outside the VPC, and to call them from inside without going over the internet, add a VPC endpoint.
- Watch out for: Size the address range generously up front: the first block cannot be grown or shrunk (blocks can be added), and ranges must not overlap once you connect to other VPCs or an on-premises network. EKS uses a VPC IP address per pod, so addresses run out far faster than the server count suggests. The default is 5 VPCs per Region (it can be raised).
- In this app: There is one VPC per Region, drawn only as a frame. Load balancers, compute, cache, and the database go inside it, and SQS outside. Address ranges and running out of addresses, security groups, routing, NAT gateways, and VPC endpoints are not modeled: connected elements can always communicate.
- Related: Subnet, Region, EKS
- Docs: [What is Amazon VPC?](https://docs.aws.amazon.com/vpc/latest/userguide/what-is-amazon-vpc.html)

## Subnet

- id: subnet
- Alias: Pale area inside the frame
- Summary: A slice of the VPC's address range, where exposure to the outside is decided
- What it does: A subnet is one range within the VPC's IP address range and exists in a single Availability Zone (it cannot span zones). The route table attached to a subnet determines where its resources can send traffic. With a direct route to an internet gateway it is a public subnet, without one a private subnet, and with no route out of the VPC at all an isolated subnet.
- When to use it: Put only what receives traffic from outside (internet-facing load balancers) in public subnets and application servers in private ones. A common layout separates databases and caches so they accept traffic only from the application subnets. To prepare for a zone going down, create each tier's subnets in two or more zones.
- Watch out for: Resources in a private subnet need a NAT device (NAT gateway) to reach the internet. In each subnet CIDR block, the first four addresses and the last one, five in all, cannot be used. On EKS, nodes and pods use subnet addresses, so in a small subnet pods can fail to start even when nodes have room.
- In this app: There are three subnets (public · private · data), and an element's product decides where it goes: ALB in public, EKS and Lambda in private, ElastiCache and RDS in data. Real Lambda functions are more often used without attaching to a VPC, but here they are treated as functions that call the database and cache and are placed in private. Subnets are drawn one per tier rather than per zone, and running out of addresses and rules blocking traffic between subnets are not modeled.
- Related: VPC, Availability Zone, Load balancer · ALB, DB · RDS
- Docs: [Subnets for your VPC](https://docs.aws.amazon.com/vpc/latest/userguide/configure-subnets.html)

## Routing policy

- id: routingPolicy
- Alias: How Route 53 chooses
- Summary: Decides which of the records with the same name to answer with
- What it does: Latency answers with the record of the Region that has the lowest latency for the user, based on latency data AWS collects. Weighted answers with each record in proportion to its weight divided by the total. Failover answers only with the primary while it is healthy, and with the secondary when it is not.
- When to use it: Use latency when users are on several continents and you want lower response times. Use weighted to shift traffic gradually to a new Region or version, or when Regions differ in size. Use failover for a setup where one Region normally takes traffic and another stands by (active-passive).
- Watch out for: Latency routing picks the Region with the lowest latency, not the geographically closest, and latency changes over time, so the same user can get different answers. A weight of 0 means send nothing, but if every record with a weight above 0 is unhealthy, Route 53 answers with the 0-weight records. Unhealthy Regions are taken out automatically only when the records have health checks attached or, for alias records, Evaluate Target Health turned on.
- In this app: Choose one of the three on the Route 53 card. Latency picks the lowest Region from a table of latency between user locations and Regions, and the table's values do not change. Weights are integers from 0 to 255, and if all are 0 traffic is split evenly. Other policies such as geolocation, and combining policies, are not modeled.
- Related: Route 53, Region, Health check, Failover
- Docs: [Choosing a routing policy](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/routing-policy.html)

## Health check

- id: healthCheck
- Alias: Route 53 health check
- Summary: Periodically asks whether an endpoint responds and judges its health
- What it does: Route 53 health checks send requests to an endpoint at a regular interval from health checkers in several locations. When consecutive failures reach the failure threshold the endpoint is considered unhealthy, and after the same number of consecutive successes it is considered healthy again. With a health check attached to a record, Route 53 leaves unhealthy records out of its answers.
- When to use it: Attach one to each record if traffic should move elsewhere on its own when a Region or endpoint dies. The interval is 30 seconds by default and can be lowered to 10, and the failure threshold is 3 by default, chosen from 1 to 10. Time to detection is interval × threshold, which is 90 seconds with the defaults.
- Watch out for: A record without a health check is always treated as healthy, so Route 53 keeps answering with a dead Region. An alias record that points to an ELB follows the load balancer's health when Evaluate Target Health is on, without a separate health check. With latency and weighted routing, when all records are unhealthy Route 53 treats them all as healthy and answers as usual, so traffic keeps flowing and fails. A lower threshold detects sooner, but brief errors make a Region drop out and come back.
- In this app: Turned on and off on the Route 53 card, with the same values used for every Region. A Region is marked unhealthy interval × threshold after its outage starts, and marked healthy the same time after the outage ends. Aggregation across health checkers, the response timeout, and Evaluate Target Health, which follows the ELB's own health, are not modeled.
- Related: Route 53, Routing policy, Failover
- Docs: [How Amazon Route 53 determines whether a health check is healthy](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover-determining-health-of-endpoints.html)

## Failover

- id: failover
- Alias: DNS failover
- Summary: Traffic headed for a dead Region moves to the remaining Regions
- What it does: Failing over through DNS takes two stages. The health check marks the Region unhealthy and Route 53 changes its answer, and then resolver and client caches expire after the TTL and pick up the new answer. The formula given on the AWS blog is failover time = TTL + interval × threshold, which is 150 seconds with the health check defaults (30 seconds × 3) and the 60-second TTL of ELB alias records.
- When to use it: When the service must survive one Region going down, run two or more Regions and fail over between them. Set the interval and threshold from how fast failover has to be, and check at the same time whether the remaining Regions can absorb the traffic that moves.
- Watch out for: Before detection, every request sent to the dead Region fails, and after it, clients whose cache has not expired keep going to the dead Region. The remaining Regions take more traffic than usual all at once, so without headroom set aside they overflow until autoscaling catches up. Users who failed over connect to a more distant Region and see longer response times, and if data was not replicated between Regions, failing over does not make the service usable.
- In this app: From detection, the dead Region's share is treated as shrinking evenly over the 60-second TTL as it moves (an approximation that cache expiry is spread evenly). Failback follows the same formula. During the outage, requests to that Region fail immediately, and data replication and write Regions, and resolvers that do not honor the TTL, are not modeled.
- Related: Health check, Routing policy, Region, Route 53
- Docs: [Configuring DNS failover](https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/dns-failover-configuring.html)
