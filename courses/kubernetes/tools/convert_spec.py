# What convert_legacy.py needs per lesson (T-007: Modules 0-1). Add Module 2 here for T-008.
# sections: one new id per old <section>, in order (the old quiz section must be "quiz", the lab "lab").
# benches: widget type -> (h3, eyebrow, "What to notice" note); quiz: per question, one explanation per option.
# New text only: hero, section ids, bench titles and notes, quiz explanations, flashcards.
# Everything else is copied from the old lesson files by convert_k8s.py.

LESSONS = {}

# ---------------------------------------------------------------- m00-l01
LESSONS["m00-l01"] = dict(
  old="m0-l1",
  hero=dict(eyebrow="Module 0 · Docker refresher · Lesson 1 of 3", time="1.5 h session", needs="Docker installed", lab="Your laptop"),
  sections=["namespaces", "cgroups", "quiz", "lab"],
  benches={
    "nsviews": ("One process, two views", "Namespaces",
      "Switch between the two points of view. The highlighted nginx processes are in both lists, only their PIDs change (2261 on the host, 1 inside). The kernel row never changes: it is shared, not a namespace."),
    "cgroup": ("Memory versus CPU limits", "cgroups",
      "Drag “The app needs” above the memory limit: the container is OOMKilled with exit code 137. Drag “The app wants” above the CPU limit: it keeps running and is only throttled. Each card also shows the <code>docker run</code> flag and the Kubernetes field that set the same cgroup value."),
    "lab": ("Lab steps", "Your laptop · 8 steps",
      "Step 3 shows one nginx process with two PIDs, and step 6 ends with exit code 137: namespaces and the OOM killer, seen on your own machine."),
  },
  quiz=[
    dict(id="ps-host", diff=1, expl=[
      "Namespaces narrow what the container sees, not what the host sees. The host’s process list includes every container’s processes.",
      "There is no virtual machine inside a container. The host’s kernel runs nginx directly as an ordinary process.",
      "Correct. Inside the container nginx has small PIDs; on the host it appears under its real ones.",
      "dockerd is in the list too, but it doesn’t run your app itself: nginx is a process of its own (Lesson 0.3 shows who starts it)."]),
    dict(id="mem-limit", diff=1, expl=[
      "That is what happens with CPU, which is compressible. Memory a process already holds can’t be handed out more slowly.",
      "Docker may let a container use some swap if the host has it (see <code>--memory-swap</code>), but that only moves the ceiling: past it the process is still OOM-killed. Your Kubernetes nodes run with swap off (Lesson 2.1).",
      "Correct. The kernel can’t take memory back from a running process, so it kills it with SIGKILL: 128 + 9 = 137.",
      "Nothing raises a limit by itself. Docker and Kubernetes only write the setting; the kernel enforces it."]),
    dict(id="cpu-limit", diff=1, expl=[
      "That is the memory behaviour. CPU time can simply be handed out more slowly, so nothing has to die.",
      "Correct. The kernel gives it fewer time slices; it runs slower but keeps running.",
      "The limit is on total CPU time, not on which core runs the process. Another core would not give it more time.",
      "Nothing crashed, so there is nothing to restart. A throttled container is slow, not restarted."]),
    dict(id="shared", diff=1, expl=[
      "By default each container gets its own network namespace. Containers in one pod share one on purpose, but that is a choice, not a rule.",
      "The hostname lives in the UTS namespace, and each container gets its own: by default, its short container ID.",
      "Correct. Namespaces are per container; there is one kernel for the whole host.",
      "Each container has its own PID namespace with its own PID 1. On the host, PID 1 is systemd."]),
  ],
  cards=[
    ["What a container is", "An ordinary Linux process started by the host’s kernel, with a narrowed view (namespaces) and capped resources (cgroups). No virtual machine inside."],
    ["Namespaces", "Decide what a process can <b>see</b>: process IDs (PID), interfaces and ports (network), the filesystem tree (mount), the hostname (UTS)."],
    ["cgroups", "Decide how much a process can <b>use</b>: memory, CPU time, number of processes. <code>docker run --memory</code> / <code>--cpus</code> and Kubernetes <code>resources.limits</code> write them."],
    ["Shared by every container on a host", "The kernel. That is why a container can’t run a different kernel than its host."],
    ["Memory above the limit", "Not compressible: the kernel’s OOM killer ends the process. Exit code 137 = 128 + signal 9 (SIGKILL). Kubernetes shows <code>OOMKilled</code>."],
    ["CPU above the limit", "Compressible: the process is throttled (fewer time slices) and gets slower, but is never killed for it."],
    ["Containers in one pod", "Share the network namespace: they reach each other on <code>localhost</code> and can’t both use the same port."],
    ["Seeing a container from the host", "Its processes are in the host’s list under their real, larger PIDs: <code>docker run --rm --pid=host alpine ps</code> shows nginx with its host PID."],
  ],
)

# ---------------------------------------------------------------- m00-l02
LESSONS["m00-l02"] = dict(
  old="m0-l2",
  hero=dict(eyebrow="Module 0 · Docker refresher · Lesson 2 of 3", time="1.5 h session", needs="Lesson 0.1", lab="Your laptop"),
  sections=["layers", "multi-stage", "writable-layer", "tags", "quiz", "lab"],
  benches={
    "layers": ("Instruction order and the build cache", "Small Node.js API · typical times",
      "Pick “Edit one line in server.js”. With “Copy everything first” the rebuild takes 52.5 s, because <code>npm ci</code> runs again; with “Dependencies first” the same edit takes 14.5 s. Adding a dependency or bumping the base image costs about the same in both orders."),
    "sizes": ("Single stage versus multi-stage", "Example sizes",
      "Compare the two bars: about 1,348 MB against 225 MB. The Debian base image and the dev dependencies make most of the difference; your own code is a sliver in both."),
    "explain": ("A multi-stage Dockerfile, line by line", "Click a highlighted line",
      "Lines in the first stage are labelled “Build stage · thrown away”, lines in the second “Final stage · what ships”. Only <code>COPY --from=build</code> carries anything from one stage to the other."),
    "tags": ("A tag moves, a digest doesn’t", "Scenario",
      "Push a rebuild as 1.4, then start a pod on k8s-2: the two nodes now run different code under the same tag. Reset, turn on “Reference by digest” and try again: every node runs the same image."),
    "lab": ("Lab steps", "Your laptop · 8 steps",
      "Step 3 shows the dependency steps as CACHED, step 5 shows the size gap between <code>api:dev</code> and <code>api:fat</code>, and step 6 shows the same tag with a new ID."),
  },
  quiz=[
    dict(id="cache", diff=1, expl=[
      "The cache works top-down: the first changed instruction is <code>COPY . .</code>, and every layer after it rebuilds too, even if its own input is the same.",
      "Correct. <code>COPY . .</code> sees a changed file, so it and everything below rebuild, including the slow <code>npm ci</code>.",
      "Layers above the first change, <code>FROM</code> included, still come from the cache. Only a new base image rebuilds from the top.",
      "Docker checksums the files <code>COPY</code> brings in, and any change invalidates that layer. It can’t tell code from dependencies."]),
    dict(id="multistage", diff=1, expl=[
      "BuildKit can build independent stages at the same time, but that is a side benefit. The point is what ends up in the final image.",
      "Correct. Only what you copy out with <code>COPY --from</code> reaches the image you ship.",
      "It doesn’t add layers to the shipped image; the final stage usually has fewer and smaller ones.",
      "Kubernetes runs any OCI image, single-stage or not. Multi-stage is about size and attack surface."]),
    dict(id="writable", diff=1, expl=[
      "Correct. Files a container writes land in its own writable layer, which is removed with the container.",
      "Image layers are read-only and never change, so there is nothing to roll back. The files were never in them.",
      "Stopping keeps the writable layer: <code>docker start</code> brings the files back. Only removing the container deletes it.",
      "Log rotation touches the container’s log files, not files inside its filesystem."]),
    dict(id="tag-moved", diff=2, expl=[
      "The kernel is shared by the container, but the image content would still be the same. The “same” tag behaving differently usually means different content.",
      "Correct. The node that pulled earlier still runs the old build under the same tag.",
      "Kubernetes runs exactly the image each node pulled. The question is what the tag pointed at when each node pulled it.",
      "Both pods come from the same Deployment, so they get the same limits. Different behaviour points at different code."]),
  ],
  cards=[
    ["The build cache rule", "Docker reuses layers until the first instruction whose input changed. From there, every layer rebuilds."],
    ["A good Dockerfile order", "What changes least at the top, most at the bottom: copy the package files, install dependencies, then copy the source."],
    ["Multi-stage build", "Compile in one stage, then <code>COPY --from=build</code> only the output into a fresh, small base. Compilers, dev dependencies and source stay behind."],
    ["Size of the example API", "Single stage on <code>node:22</code>: about 1,348 MB. Multi-stage on <code>node:22-alpine</code>: about 225 MB (uncompressed)."],
    ["The writable layer", "One thin layer per container on top of the read-only image layers. Everything the container writes lands there; removing the container deletes it."],
    ["Where data that must survive goes", "A volume in Docker, a PersistentVolumeClaim in Kubernetes (Module 6)."],
    ["Tag versus digest", "A tag (<code>api:1.4</code>) is a movable pointer. A digest (<code>sha256:…</code>) is the hash of the content and always means one exact image."],
    ["Tagging rules for this course", "Never deploy <code>latest</code>, never push a rebuild under an existing tag, give every build a new tag (a version or the Git commit)."],
  ],
)

# ---------------------------------------------------------------- m00-l03
LESSONS["m00-l03"] = dict(
  old="m0-l3",
  hero=dict(eyebrow="Module 0 · Docker refresher · Lesson 3 of 3", time="2 h session", needs="Lesson 0.2", lab="Your laptop + a GitHub account"),
  sections=["runtime", "signals", "mapping", "quiz", "lab"],
  benches={
    "diagram": ("From docker run to a running process", "Step through, or click a box",
      "Steps 3 to 6 are the same for Docker and Kubernetes; step 7 shows the kubelet joining at containerd, with no dockerd. Click or press Enter on any box to read what it does. On a phone the diagram scrolls sideways inside its frame."),
    "sigterm": ("What happens when a pod is stopped", "Exec or shell form · handler or not",
      "Only the exec form together with a SIGTERM handler shuts down cleanly, in about 2 s. The other three combinations run the full 30 s grace period and end in SIGKILL."),
    "explain": ("A Compose file, key by key", "Click a highlighted key",
      "Most keys become a separate Kubernetes object: Deployment, Service, ConfigMap, Secret, StatefulSet, PersistentVolumeClaim. Two become no object at all: <code>depends_on</code> has no equivalent, and <code>restart: always</code> is built in."),
    "lab": ("Lab steps", "Your laptop + GitHub · 7 steps",
      "Step 5 is the real test: about 10 seconds means your app ignores SIGTERM, under 2 seconds means it shuts down cleanly."),
  },
  done_when=dict(module="0",
    intro="Module 0 is finished when you can explain each of these without notes, and the week 1 milestone is in your repo.",
    items=[
      "Why deleting a container loses the data it wrote (<a href=\"#m00-l02\">Lesson 0.2</a>, the writable layer).",
      "What happens to your app when it is stopped: SIGTERM, the grace period, SIGKILL, and why the CMD form matters (this lesson).",
      "What each key of your Compose file becomes in Kubernetes (this lesson).",
      "Your image is in GitHub Container Registry and your Compose stack is committed (lab steps 2 and 7)."],
    note="Say each answer out loud or write it down in two or three sentences. If one is shaky, reopen the widget for it: the cheat sheet below is a quick reminder."),
  quiz=[
    dict(id="stop-signal", diff=1, expl=[
      "SIGKILL comes last, and only if the app is still running when the grace period ends.",
      "Correct. SIGTERM, then a grace period (<code>terminationGracePeriodSeconds</code>, 30 s by default), then SIGKILL.",
      "Kubernetes doesn’t call your app to stop it; it sends a signal. (An optional preStop hook can run a command or an HTTP call first.)",
      "Nothing is frozen: the app gets a signal so it can finish its requests and exit."]),
    dict(id="shell-form", diff=2, expl=[
      "Node.js exits within moments when it gets SIGTERM and handles it. Exactly 10 seconds every time is Docker’s timeout, not slowness.",
      "Correct. With the shell form, <code>/bin/sh</code> is PID 1 and node never hears SIGTERM, so Docker waits 10 s and sends SIGKILL.",
      "Docker waits <em>up to</em> 10 s. An app that exits on SIGTERM stops in about a second.",
      "The healthcheck has nothing to do with stopping. The wait is <code>docker stop</code>’s timeout."]),
    dict(id="depends-on", diff=1, expl=[
      "There is no such field. Kubernetes doesn’t order the start of one workload after another.",
      "Correct. Pods start in any order and can restart at any time, so the app retries, and a readiness probe keeps it out of traffic meanwhile.",
      "Service types are ClusterIP, NodePort, LoadBalancer and ExternalName. None of them orders startup.",
      "Kubernetes namespaces group objects by name. They say nothing about start order."]),
    dict(id="node-runtime", diff=1, expl=[
      "dockerd isn’t installed on your nodes. Kubernetes removed its Docker Engine support in version 1.24.",
      "Correct. kubelet → CRI → containerd → shim → runc.",
      "kube-proxy programs Service routing on each node. It never starts containers.",
      "The scheduler only picks a node and writes it into the pod. The kubelet on that node starts it."]),
  ],
  cards=[
    ["The chain under <code>docker run</code>", "docker CLI → dockerd → containerd → shim → runc → your process."],
    ["The chain on a Kubernetes node", "kubelet → CRI → containerd → shim → runc → your process. No dockerd."],
    ["containerd-shim", "One small process per container that stays as its parent and keeps its exit code and output, so containerd can restart without killing containers."],
    ["runc", "Creates the namespaces and cgroups, starts your process inside them, then exits. A command, not a daemon."],
    ["How a pod is stopped", "SIGTERM, then <code>terminationGracePeriodSeconds</code> (30 s by default), then SIGKILL. <code>docker stop</code> waits 10 s."],
    ["Exec form versus shell form", "<code>CMD [\"node\", \"server.js\"]</code>: node is PID 1 and gets SIGTERM. <code>CMD node server.js</code>: <code>/bin/sh -c</code> is PID 1 and usually doesn’t pass it on."],
    ["If you can’t change the code", "Start the container with a tiny init such as <code>tini</code>, which forwards signals."],
    ["<code>depends_on</code> in Kubernetes", "No equivalent. The app retries its connections; a readiness probe keeps it out of traffic until it can serve."],
    ["Compose keys in Kubernetes", "Stateless service → Deployment. <code>ports</code> → Service (+ Gateway and HTTPRoute). <code>environment</code> → ConfigMap. <code>env_file</code> → Secret. Database → StatefulSet. Named volume → PersistentVolumeClaim."],
  ],
)

# ---------------------------------------------------------------- m01-l01
LESSONS["m01-l01"] = dict(
  old="m1-l1",
  hero=dict(eyebrow="Module 1 · How Kubernetes thinks · Lesson 1 of 2", time="1.5 h session", needs="Module 0", lab="A kind cluster on your laptop"),
  sections=["desired-state", "objects", "quiz", "lab"],
  benches={
    "reconcile": ("Reconciliation simulator", "One reconcile pass every 1.2 s", None),  # note = the old "Things to notice" paragraph
    "explain": ("Anatomy of a Deployment", "Click a highlighted key",
      "Keys above <code>status</code> are labelled “You write this”; the shaded status block is labelled “Kubernetes writes this”. Many keys end with a command to try on the cluster in the lab."),
    "lab": ("Lab steps", "kind cluster on your laptop · 7 steps",
      "In step 4 every deleted pod is replaced within seconds; in step 5, scaling to 0 removes them and they stay away. That is the difference between breaking reality and changing the wish."),
  },
  quiz=[
    dict(id="who-recreated", diff=1, expl=[
      "The kubelet restarts containers inside a pod that still exists. A deleted pod is gone; a new Pod object, with a new name, had to be created.",
      "The scheduler only chose a node for the new pod after it existed. It never creates pods.",
      "Correct. It saw 2 pods where its spec asks for 3, and created one.",
      "etcd only stores objects. It has no logic to bring anything back."]),
    dict(id="scale-zero", diff=1, expl=[
      "The ReplicaSet still wants 3 pods, so it creates new ones within seconds.",
      "Correct. Change the wish: <code>replicas: 0</code> removes every pod and keeps the Deployment.",
      "That takes a whole node away from every app on it. Kubernetes would eventually mark the node NotReady and recreate its pods elsewhere.",
      "The Deployment still asks for 3 replicas, so its controller creates a new ReplicaSet."]),
    dict(id="apply-created", diff=1, expl=[
      "Pods are created, scheduled and started after <code>apply</code> returns. They may still be Pending, or not exist yet.",
      "Pulling happens on a node, several steps later (Lesson 1.2).",
      "Correct. “created” means the API server stored the object in etcd. Everything else is still to come.",
      "Being reachable needs running, ready pods and a Service. None of that is guaranteed yet."]),
    dict(id="cp-down", diff=2, expl=[
      "Containers run under the kubelet and containerd on VM2. They don’t need the control plane to keep running.",
      "Correct. Running pods keep serving, but nothing schedules, scales or heals until VM1 is back.",
      "Nothing moves pods back. When the control plane returns, controllers reconcile whatever they find.",
      "A worker can’t take over: it runs no API server and no etcd. Surviving this needs a highly available control plane with three nodes (Module 12b)."]),
  ],
  cards=[
    ["Desired state", "What you stored: the object’s <code>spec</code>. “3 copies of my web app.”"],
    ["Actual state", "What is really running, reported in <code>status</code> by controllers and kubelets."],
    ["Control loop", "Compare desired with actual, act on the difference, repeat. Any gap is work to do."],
    ["The four parts of every object", "<code>apiVersion</code> and <code>kind</code> (what it is), <code>metadata</code> (its name), <code>spec</code> (your wish), <code>status</code> (the cluster’s report)."],
    ["Who writes <code>status</code>", "Controllers and kubelets. Never put it in your YAML files: it is overwritten all the time."],
    ["Labels", "Key-value tags. Services, ReplicaSets and <code>kubectl -l</code> find objects by labels, not by name."],
    ["Deleting a pod versus scaling to 0", "A deleted pod is replaced by the ReplicaSet controller. To remove pods for good, change <code>spec.replicas</code>."],
    ["The control plane goes down", "Running pods keep serving; nothing schedules, scales or heals until it is back."],
    ["<code>kubectl explain</code>", "The API docs for any field from the terminal: <code>kubectl explain deployment.spec.replicas</code>, add <code>--recursive</code> for a whole tree."],
  ],
)

# ---------------------------------------------------------------- m01-l02
LESSONS["m01-l02"] = dict(
  old="m1-l2",
  hero=dict(eyebrow="Module 1 · How Kubernetes thinks · Lesson 2 of 2", time="1.5 h session", needs="Lesson 1.1", lab="A kind cluster on your laptop"),
  sections=["components", "quiz", "lab"],
  benches={
    "diagram": ("Eleven hops from kubectl apply to a running pod", "Step through, or click a box",
      "kubectl is done at step 3, before anything runs. Steps 4 to 7 all start the same way: a component notices a change through the API server and acts on it. The lab breaks the journey at step 6 (the scheduler) and step 9 (the image pull)."),
    "lab": ("Lab steps", "Your kind cluster · 8 steps",
      "Each failure names its component: the ErrImagePull messages come from the kubelet, the Pending pod’s reason from default-scheduler. Matching a symptom to a step of the diagram is the debugging skill of this module."),
  },
  done_when=dict(module="1",
    intro="Module 1 is finished when you can do this without notes.",
    items=[
      "Describe every step from <code>kubectl apply</code> to a running container: which component acts, what it reads and what it writes (the diagram above).",
      "Given a stuck pod, name the step where it stopped and the component to look at: no <code>nodeName</code> → scheduler; ErrImagePull → kubelet and containerd (lab steps 3–7)."],
    note="Try it: close this page, draw the boxes from memory, and number the eleven steps. Then compare with the diagram."),
  quiz=[
    dict(id="etcd-door", diff=1, expl=[
      "Correct. Every other component reads and writes through it.",
      "The controller manager reads and writes objects through the API server, like everyone else.",
      "Kubelets talk to the API server, never to etcd.",
      "The scheduler writes its decision (<code>nodeName</code>) through the API server too."]),
    dict(id="pending", diff=1, expl=[
      "No node, no container, no logs: nothing has started yet.",
      "Correct. <code>kubectl describe pod</code> shows the scheduler’s reason under Events.",
      "A node pulls the image after scheduling. Without a node, no pull was tried.",
      "Probes run against a started container on a node. This pod never got that far."]),
    dict(id="errimagepull", diff=1, expl=[
      "Scheduling already succeeded: the pod is bound to k8s-2.",
      "Correct. The kubelet asked containerd to pull, the pull failed, and the kubelet reported it.",
      "etcd stores the status the kubelet reports. It doesn’t produce events itself.",
      "The Deployment controller created the ReplicaSet long before. It never pulls images."]),
    dict(id="oci", diff=1, expl=[
      "Docker and containerd use the same OCI image format, so nothing needs rebuilding.",
      "Correct. What Kubernetes removed was Docker Engine as a runtime, not Docker-built images.",
      "kubectl has no conversion command, and there is nothing to convert.",
      "Any node with containerd runs them, including your VMs."]),
  ],
  cards=[
    ["The only component that touches etcd", "The API server. Every other component goes through it."],
    ["What the API server checks", "Authentication, authorization (RBAC), admission (defaults, policies such as Pod Security), validation. Then it stores the object."],
    ["Controller manager", "One process running dozens of control loops (Deployment, ReplicaSet, Node, Job…), each watching one kind of object."],
    ["Scheduler", "Picks a node for every pod without one: filters out nodes that can’t fit it (requests, taints, affinity), scores the rest, writes <code>nodeName</code>. Starts nothing."],
    ["kubelet", "The agent on every node: starts the pods bound to its node through containerd, runs probes, reports status to the API server."],
    ["Pending with an empty <code>nodeName</code>", "Stuck at the scheduler. Read Events in <code>kubectl describe pod</code>, e.g. “Insufficient cpu”."],
    ["ErrImagePull, ImagePullBackOff", "Stuck on the node: a wrong tag or missing credentials. Reported by the kubelet."],
    ["CNI plugin", "Gives every pod an IP address and connects pods across nodes. On your VMs it is Cilium, which also enforces NetworkPolicies."],
    ["Why images from <code>docker build</code> still run", "They are OCI images, and containerd, which Docker also uses underneath, runs them unchanged."],
  ],
)
