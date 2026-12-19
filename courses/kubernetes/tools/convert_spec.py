# What convert_legacy.py needs per lesson (T-007: Modules 0-1, T-008: Module 2).
# sections: one new id per old <section>, in order (the old quiz section must be "quiz", the lab "lab").
# benches: widget type -> (h3, eyebrow, "What to notice" note), or "<section id>:<type>" when a lesson uses a type
#   twice; "lab" also covers the compact lab-values form (env) that Module 2 labs have above their steps.
# quiz: per question, one explanation per option.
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

# ================================================================ Module 2 (T-008)

# ---------------------------------------------------------------- m02-l01
LESSONS["m02-l01"] = dict(
  old="m2-l1", task="T-008",
  hero=dict(eyebrow="Module 2 · Build the cluster with kubeadm · Lesson 1 of 5", time="1.5 h session", needs="Module 1", lab="Both VMs + your DNS provider"),
  sections=["layout", "values", "node-prep", "quiz", "lab"],
  benches={
    "diagram": ("One API name, two paths", "Step through, or click a box",
      "Steps 1 and 3 ask the same question and get different answers: public DNS gives your laptop VM1’s public IP, <code>/etc/hosts</code> gives VM2 its private IP. Only step 2 crosses the firewall; steps 4 and 5 stay on the private network. Click or press Enter on any box to read what it does. On a phone the diagram scrolls sideways inside its frame."),
    "env": ("Your lab values", "Saved in this browser",
      "As you type, the three tables under the form fill in: the DNS records to create, the two <code>/etc/hosts</code> lines and the firewall rules. The Checks list turns red if a private IP is outside the private ranges or overlaps the pod range 10.244.0.0/16 or the service range 10.96.0.0/12 that Lesson 2.3 uses."),
    "explain": ("The node prep, line by line", "Click a highlighted line",
      "Two lines are about routing pod packets (<code>ip_forward</code> and <code>bridge-nf-call-iptables</code>), one about predictable memory limits (<code>swapoff</code>) and one about certificates (<code>timedatectl</code>). The lab runs every line on both VMs, with your own private IPs in <code>/etc/hosts</code>."),
    "lab": ("Lab steps", "Both VMs + your DNS provider · 11 steps",
      "Step 5 is the one to check twice: <code>getent hosts</code> must print VM1’s private IP, or kubeadm and the kubelet will take the public path in Lessons 2.3 and 2.4. Keep these commands in a script in your own repo as you go; Lesson 2.5 commits it. Step 11’s snapshot is your undo button for the rest of the module."),
  },
  quiz=[
    dict(id="two-answers", diff=1, expl=[
      "<code>/etc/hosts</code> is answered locally, but saving a DNS lookup isn’t the point. The point is which path the traffic takes.",
      "Correct. Your laptop has to come in through the firewall on the public IP; node traffic should never leave the private network.",
      "A cluster works with one address per node. Two answers for one name are this lab’s choice, to keep node traffic private and port 6443 closed.",
      "The certificate is issued for the name <code>api.k8s.&lt;domain&gt;</code>, so it is valid on both paths. Lesson 2.3’s lab shows the name in its list."]),
    dict(id="name-not-ip", diff=1, expl=[
      "An IP works in a kubeconfig if it is in the certificate. The trouble is changing it later: every file that contains it would have to change.",
      "Correct. Point the name somewhere else and every certificate, kubeconfig and join command keeps working.",
      "If anything, a name adds a lookup. Its value is that it can point somewhere else later.",
      "kubeadm works without a name and uses the node’s IP instead. You would just lose the easy way to add control planes in Module 12b."]),
    dict(id="ip-forward", diff=1, expl=[
      "The 4 stands for IPv4. A sysctl setting changes how the kernel routes packets; it opens no firewall ports.",
      "Correct. Packets to and from pods aren’t addressed to the node itself, so the node has to route them.",
      "IPv4 already works: you reached the VM over it with SSH. This setting only lets the node pass on packets meant for someone else.",
      "An SSH connection ends on the node itself, so it isn’t forwarded. Forwarding is for packets passing through, such as pod traffic."]),
    dict(id="no-ufw", diff=1, expl=[
      "ufw only writes firewall rules for the kernel; speed isn’t the problem.",
      "Correct. Pod traffic is routed through the node, and ufw drops routed traffic unless you write rules for it.",
      "Blocking ports is exactly what ufw does. The trouble is the routed traffic it also blocks by default.",
      "ufw is free and comes with Ubuntu. The reason is how it treats forwarded packets."]),
  ],
  cards=[
    ["One name, two answers", "<code>api.k8s.&lt;domain&gt;</code>: public DNS gives VM1’s <b>public</b> IP (your laptop); <code>/etc/hosts</code> on both VMs gives its <b>private</b> IP (node traffic)."],
    ["Why the API endpoint is a name", "Certificates, kubeconfigs and the join command all point at it. Moving it later (Module 12b) means changing DNS and <code>/etc/hosts</code>, not reissuing files."],
    ["Ports open to the internet", "22 and 6443 from your own IP only; 80 and 443 from anyone (from Module 5); everything else blocked. The private network stays fully open between the VMs."],
    ["Cloud firewall, not ufw", "ufw’s default forward policy drops routed traffic, and every pod packet is routed through the node."],
    ["Swap off", "By default the kubelet refuses to start with swap on: swapping makes memory limits and eviction unpredictable."],
    ["overlay and br_netfilter", "<code>overlay</code>: the filesystem that stacks image layers. <code>br_netfilter</code>: lets firewall rules see traffic crossing Linux bridges."],
    ["The three sysctl settings", "<code>net.ipv4.ip_forward = 1</code> routes pod packets. <code>net.bridge.bridge-nf-call-iptables</code> and <code>…ip6tables = 1</code> send bridged traffic through iptables, where kube-proxy writes Service rules."],
    ["Two checks before kubeadm", "<code>stat -fc %T /sys/fs/cgroup</code> prints <code>cgroup2fs</code>; <code>timedatectl</code> says the clock is synchronized, because certificates have start and end times."],
  ],
)

# ---------------------------------------------------------------- m02-l02
LESSONS["m02-l02"] = dict(
  old="m2-l2", task="T-008",
  hero=dict(eyebrow="Module 2 · Build the cluster with kubeadm · Lesson 2 of 5", time="1.5 h session", needs="Lesson 2.1", lab="Both VMs"),
  sections=["containerd", "versions", "quiz", "lab"],
  benches={
    "explain": ("containerd’s config for Kubernetes", "Click a highlighted part",
      "The lab changes only two lines: <code>SystemdCgroup = true</code> (step 2) and the <code>sandbox</code> pause image (step 5). <code>version = 3</code> and section names with <code>io.containerd.cri.v1</code> mark a containerd 2.x config; a guide that writes <code>io.containerd.grpc.v1.cri</code> is for 1.x."),
    "skew": ("Which versions may work together", "Pick a scenario, or set each version",
      "“apt upgrade from the v1.37 repo” is unsupported because the kubelet becomes newer than the API server. “Halfway through an upgrade” (API server 1.37, kubelet still 1.36) is supported: that is why the control plane goes first. “Old kubectl on the laptop” is two versions behind, one too many."),
    "lab": ("Lab steps", "Both VMs · 8 steps",
      "“Your lab values” above the steps holds the values from Lesson 2.1; step 7 fills in each VM’s private IP. Step 8 ends with the kubelet restarting every few seconds: correct until Lesson 2.3 gives it a configuration."),
  },
  quiz=[
    dict(id="systemd-cgroup", diff=1, expl=[
      "The driver decides who creates the cgroups, not how fast containers start.",
      "Correct. With one manager, containerd and the kubelet both go through systemd, so nothing fights over the cgroup tree.",
      "Your nodes run cgroup v2, which Kubernetes 1.36 needs. The driver setting is separate from the cgroup version.",
      "Docker isn’t installed on your nodes. containerd and systemd are the two that must agree."]),
    dict(id="kubelet-skew", diff=1, expl=[
      "The same version is the simplest case, but older kubelets are allowed too. That is what makes upgrading node by node possible.",
      "Correct. Up to three minor versions older, never newer.",
      "A kubelet newer than the API server (1.37) is never supported. “One either way” is kubectl’s rule.",
      "1.32 and older are more than three versions behind, and anything newer than 1.36 is too new."]),
    dict(id="apt-hold", diff=1, expl=[
      "A held package takes the same space. Holding only stops apt from changing its version.",
      "Correct. kubeadm upgrades go control plane first, then each node, at a time you choose.",
      "Holding changes nothing about how a program runs, only whether apt may upgrade it.",
      "Updates work fine when they go through <code>kubeadm upgrade</code> (Module 12). The danger is an update at the wrong time or in the wrong order."]),
    dict(id="kubelet-loop", diff=1, expl=[
      "containerd runs on its own; <code>crictl info</code> in step 6 shows it answering. The kubelet restarts because its config file doesn’t exist yet.",
      "Correct. kubeadm writes <code>/var/lib/kubelet/config.yaml</code> in the next lesson, and the loop ends.",
      "Swap on would also stop the kubelet, but you turned it off in Lesson 2.1. Here it is waiting for a config file only kubeadm writes.",
      "Holding only affects apt upgrades. It doesn’t stop a service from running."]),
  ],
  cards=[
    ["The runtime on your nodes", "containerd 2.x from Ubuntu 24.04’s updates channel, with no Docker on top. <code>crictl</code> talks to it over CRI, as the kubelet does."],
    ["<code>SystemdCgroup = true</code>", "containerd asks systemd to create container cgroups: one manager, not two. Since Kubernetes 1.34 the kubelet follows containerd’s driver, so this one line sets both."],
    ["containerd 2.x versus 1.x config", "2.x: <code>version = 3</code> and sections named <code>io.containerd.cri.v1…</code>. Guides with <code>io.containerd.grpc.v1.cri</code> are for 1.x."],
    ["The pause container", "Holds a pod’s network namespace, so app containers can restart without the pod losing its IP. Pin the tag from <code>kubeadm config images list</code>."],
    ["The Kubernetes package repository", "One channel per minor version: <code>pkgs.k8s.io/core:/stable:/v1.36/deb/</code> only ever offers 1.36 patches."],
    ["<code>apt-mark hold</code>", "Stops apt from upgrading kubelet, kubeadm and kubectl. Upgrades go through kubeadm, in order: control plane first, then each node."],
    ["Version skew rules", "kubelet: same as the API server or up to 3 minor versions older, never newer. kubectl: within one minor version either way. kubeadm: its own version or one older."],
    ["<code>--node-ip</code>", "<code>KUBELET_EXTRA_ARGS=--node-ip=&lt;private IP&gt;</code> in <code>/etc/default/kubelet</code>, so the node registers its private IP and node traffic stays private."],
    ["kubelet restarting after install", "Expected: it has no <code>/var/lib/kubelet/config.yaml</code> until <code>kubeadm init</code> or <code>join</code> writes one."],
  ],
)

# ---------------------------------------------------------------- m02-l03
LESSONS["m02-l03"] = dict(
  old="m2-l3", task="T-008",
  hero=dict(eyebrow="Module 2 · Build the cluster with kubeadm · Lesson 3 of 5", time="2 h session", needs="Lesson 2.2", lab="VM1"),
  sections=["config-file", "phases", "files", "quiz", "lab"],
  benches={
    "config-file:explain": ("kubeadm.yaml, field by field", "Click a highlighted field",
      "Fields in the first document are labelled “This node only”; the shaded ClusterConfiguration is “Whole cluster”, saved in the <code>kubeadm-config</code> ConfigMap for join and upgrade. <code>controlPlaneEndpoint</code> is the field you can’t easily add later."),
    "diagram": ("What kubeadm init writes, and who runs it", "Step through the phases, or click a box",
      "kubeadm only writes files (steps 2 to 5) and creates objects through the API (steps 8 and 9). At step 6 the kubelet, not kubeadm, starts etcd and the three control-plane components from the manifests folder, with no scheduler involved."),
    "files:explain": ("/etc/kubernetes, file by file", "Click a highlighted file",
      "Three files need care: <code>ca.key</code> can sign an admin certificate, <code>super-admin.conf</code> bypasses RBAC, and <code>admin.conf</code> is the full admin access you copy to your laptop in Lesson 2.5. <code>manifests/</code> shows the move-a-file trick that lab step 8 tries."),
    "lab": ("Lab steps", "VM1 · 10 steps",
      "Step 5 ends with k8s-1 <b>NotReady</b> and step 6 with CoreDNS <b>Pending</b>: both are expected until Lesson 2.4 installs Cilium. Step 7 proves the certificate covers your API name, and step 8 shows the kubelet stopping and starting a component because a file moved."),
  },
  quiz=[
    dict(id="who-starts-api", diff=1, expl=[
      "kubeadm runs once, during init, and exits. After a reboot nothing runs kubeadm, yet the control plane comes back.",
      "systemd starts the kubelet, the only Kubernetes component it manages. The API server is a container, started one level below.",
      "Correct. kubeadm only writes the manifest; the kubelet runs whatever is in <code>/etc/kubernetes/manifests</code>.",
      "Static pods are bound to their node by definition, so the scheduler never places them. It starts nothing anyway."]),
    dict(id="move-scheduler", diff=1, expl=[
      "etcd, the API server and every running pod are untouched. Only new pods notice.",
      "Correct. Placing new pods is the scheduler’s only job, so only that stops.",
      "The kubelet watches the folder and stops the static pod within seconds; lab step 8 waits only 20 s.",
      "kubeadm isn’t running. Nothing puts the file back until you do."]),
    dict(id="notready", diff=1, expl=[
      "A failed init stops with an error and prints no join command. Here the control-plane pods are Running.",
      "Correct. A node reports Ready only once a CNI plugin is installed.",
      "The images were pulled in step 3. A pull in progress shows as pods in ContainerCreating, not as a NotReady node.",
      "With swap on, the preflight checks would have stopped init with an error."]),
    dict(id="ca-key", diff=1, expl=[
      "Public by design: every kubeconfig carries a copy. It can check certificates, not sign them.",
      "Correct. With the CA’s private key you can sign a certificate for any user and group.",
      "That file holds kubelet settings, such as the cgroup driver. No keys inside.",
      "Your config file: addresses, version and subnets. Safe to commit, which Lesson 2.5 does."]),
  ],
  cards=[
    ["kubeadm.yaml’s two documents", "<code>InitConfiguration</code>: this node only (advertiseAddress, node name). <code>ClusterConfiguration</code>: the whole cluster, saved in the <code>kubeadm-config</code> ConfigMap."],
    ["<code>controlPlaneEndpoint</code>", "<code>api.k8s.&lt;domain&gt;:6443</code>, written into every kubeconfig, the join command and the API certificate. Set it at init: it is hard to add later."],
    ["podSubnet and serviceSubnet", "<code>10.244.0.0/16</code> for pods (a /24 per node), <code>10.96.0.0/12</code> for Service IPs; <code>10.96.0.1</code> is the API server inside the cluster. Neither may overlap your private network."],
    ["Static pods", "Pod YAML in <code>/etc/kubernetes/manifests</code>, run by the kubelet without a scheduler or even an API server. Move a file out and that component stops."],
    ["After a reboot of VM1", "systemd starts the kubelet; the kubelet starts etcd, kube-apiserver, kube-controller-manager and kube-scheduler from the manifests folder. kubeadm is not involved."],
    ["NotReady right after init", "No CNI plugin yet, so CoreDNS stays Pending too. Lesson 2.4 installs Cilium."],
    ["<code>ca.key</code>", "The cluster CA’s private key: it can sign a certificate for any user, cluster admin included. Never copy it off VM1 or commit it."],
    ["admin.conf versus super-admin.conf", "<code>admin.conf</code>: group <code>kubeadm:cluster-admins</code>, bound to cluster-admin by RBAC, for daily use. <code>super-admin.conf</code>: <code>system:masters</code>, bypasses RBAC, for emergencies only."],
    ["Certificate lifetimes", "Certificates 1 year, CAs 10 years. Check with <code>sudo kubeadm certs check-expiration</code>; Module 12 covers renewal."],
  ],
)

# ---------------------------------------------------------------- m02-l04
LESSONS["m02-l04"] = dict(
  old="m2-l4", task="T-008",
  hero=dict(eyebrow="Module 2 · Build the cluster with kubeadm · Lesson 4 of 5", time="2 h session", needs="Lesson 2.3", lab="Both VMs"),
  sections=["pod-network", "joining", "quiz", "lab"],
  benches={
    "diagram": ("One packet from pod A to pod B", "Step through, or click a box",
      "Both pods see each other’s real pod IPs at every step: no address translation. Only step 3 adds anything, a VXLAN header from VM1’s private IP to VM2’s on UDP port 8472. Step 4 is what the provider’s network sees, and what lab step 10 captures with tcpdump."),
    "explain": ("The join command, part by part", "Click a highlighted part",
      "The first lines are labelled “You run this”, the shaded ones “Happens automatically”. The token proves VM2 may join and expires after 24 hours; the hash proves to VM2 that the control plane is yours, and stays the same as long as the cluster CA does."),
    "lab": ("Lab steps", "VM1 and VM2 · 11 steps",
      "Step 7 is the check that matters most: INTERNAL-IP must show the private IPs. Step 9 is Module 2’s “Done when” in small: a pod on VM1 pings a pod on VM2, and step 10 shows the UDP 8472 packets that carried it. Save the Helm command as <code>~/cluster/cilium.sh</code> for your repo."),
  },
  quiz=[
    dict(id="ipam-mode", diff=1, expl=[
      "Both modes hand out an address when a pod starts. The difference is which range the addresses come from.",
      "Correct. The pod ranges in the diagram are the ones you planned in Lesson 2.3.",
      "Kubernetes leaves address allocation to the CNI plugin; Cilium’s default mode is valid too. This lab picks the mode that uses your planned ranges.",
      "Encryption is a separate Cilium setting (WireGuard, Module 10). IPAM only decides which addresses pods get."]),
    dict(id="ca-hash", diff=1, expl=[
      "The API server checks whether a token has expired. The hash has nothing to do with time.",
      "Correct. VM2 compares the CA it receives with the hash before it trusts anything from that server.",
      "Pod ranges come from podSubnet and the controller manager, not from the join command.",
      "There is no password in a join. The token authenticates VM2; the hash authenticates the control plane."]),
    dict(id="old-join", diff=1, expl=[
      "Nothing is wrong with the cluster; only the token expired.",
      "Correct. A new token takes one command and doesn’t affect nodes that already joined.",
      "The join runs over the private network, which the cloud firewall doesn’t filter. An authentication error also means the connection itself worked.",
      "containerd plays no part in authenticating to the API server. The error is about the token."]),
    dict(id="provider-sees", diff=2, expl=[
      "Pod IPs exist only inside the cluster. Between the VMs they travel inside the outer packet’s payload, not as its addresses.",
      "Correct. The outer header runs from one VM’s private IP to the other’s; the pod packet is the payload.",
      "The packets still cross the provider’s private network. VXLAN hides nothing; WireGuard (Module 10) would encrypt them.",
      "VXLAN is plain UDP, not TLS. Unless the app itself uses HTTPS, the inner packets are readable on the wire."]),
  ],
  cards=[
    ["The Kubernetes networking rule", "Every pod reaches every other pod by its IP, on any node, without address translation. A CNI plugin makes it true."],
    ["Cilium", "The CNI plugin on your nodes: eBPF programs route pod traffic and enforce NetworkPolicies. Between nodes it uses a VXLAN tunnel by default."],
    ["VXLAN", "Wraps each pod packet in UDP on port 8472 between the nodes’ private IPs. The extra 50 bytes are why the pod MTU is smaller than the VM’s."],
    ["<code>ipam.mode=kubernetes</code>", "Cilium uses each node’s slice of <code>10.244.0.0/16</code> (its podCIDR) instead of its default <code>10.0.0.0/8</code>, which can overlap provider networks."],
    ["Bootstrap token", "Proves a node may join; expires after 24 hours. A fresh join command: <code>kubeadm token create --print-join-command</code>."],
    ["<code>--discovery-token-ca-cert-hash</code>", "The hash of the cluster CA’s public key. The joining node refuses a control plane whose CA doesn’t match it."],
    ["How a new node gets its certificate", "The kubelet makes its own key and sends a certificate request with the bootstrap token; the cluster approves it automatically. The key never leaves the node."],
    ["A public IP under INTERNAL-IP", "<code>/etc/default/kubelet</code> with <code>--node-ip</code> is missing on that node (Lesson 2.2)."],
    ["Seeing the tunnel", "<code>sudo tcpdump -ni any udp port 8472</code> on one node while a pod on the other pings across."],
  ],
)

# ---------------------------------------------------------------- m02-l05
LESSONS["m02-l05"] = dict(
  old="m2-l5", task="T-008",
  hero=dict(eyebrow="Module 2 · Build the cluster with kubeadm · Lesson 5 of 5", time="1.5 h session", needs="Lesson 2.4", lab="Your laptop + both VMs"),
  sections=["kubeconfig", "taint", "restore-points", "quiz", "lab"],
  benches={
    "explain": ("A kubeconfig, key by key", "Click a highlighted key",
      "Every key is labelled “Shareable” except the shaded <code>client-key-data</code>, labelled “Secret”. A context pairs a cluster with a user; the lab renames the long default context to <code>course</code>."),
    "taint": ("The control-plane taint and CPU requests", "Add replicas, then remove the taint",
      "With the taint on, k8s-2 takes 7 pods and the 8th waits in Pending with “Insufficient cpu”. Remove the taint and up to 11 fit, but k8s-1 takes at most 4, because its control plane already requests about 850m of its 2000m. The scheduler adds up requests, not real use."),
    "lab": ("Lab steps", "Your laptop + both VMs · 10 steps",
      "From step 2 on, kubectl runs on your laptop over the public path. Step 6 should show pods on both nodes, proof that the taint is gone. Before step 10’s commit, check that no <code>.conf</code> file or key is in it."),
  },
  done_when=dict(module="2",
    intro="Module 2 is finished when your cluster passes these checks, run from your laptop with the <code>course</code> context.",
    items=[
      "<code>kubectl get nodes -o wide</code> shows k8s-1 and k8s-2 <b>Ready</b>, with their private IPs under INTERNAL-IP (<a href=\"#m02-l04\">Lesson 2.4</a>, lab step 7).",
      "A pod on VM1 reaches a pod on VM2: the ping in <a href=\"#m02-l04\">Lesson 2.4</a>, lab step 9, gets replies from a 10.244.1.x address.",
      "Both VMs are snapshotted at the same moment (lab step 9), and the rebuild kit is committed with no credentials in it (lab step 10)."],
    note="Lesson 2.4’s lab steps 9 and 11 repeat the pod-to-pod test in two minutes: create pods a and b, ping, delete them. Run them again whenever you restore a snapshot."),
  quiz=[
    dict(id="kubeconfig-secret", diff=1, expl=[
      "The API address. Anyone can look up the name in public DNS; the firewall, not secrecy, protects port 6443.",
      "The CA’s public certificate, used to check the server. Public by design.",
      "Correct. With the private key, anyone can act as the certificate’s owner: cluster admin.",
      "Only the name of the context kubectl uses by default."]),
    dict(id="tainted-pods", diff=1, expl=[
      "That is what happens after you remove the taint (lab step 1).",
      "Correct. App pods don’t tolerate the taint, so the scheduler keeps them off k8s-1.",
      "The taint is on k8s-1: it is the node app pods stay away from.",
      "k8s-2 accepts them: in the widget it fits 7 pods of 250m before the 8th waits."]),
    dict(id="name-mismatch", diff=2, expl=[
      "An expired certificate gives an error about dates, not about which address it covers.",
      "Correct. Switch <code>server</code> back to <code>https://api.k8s.&lt;domain&gt;:6443</code>, as in admin.conf.",
      "A blocked connection times out before any TLS happens. This error means you reached the API server.",
      "That error reads “certificate signed by unknown authority”. Here the certificate is trusted, just not for that address."]),
    dict(id="rebuild-kit", diff=1, expl=[
      "Those are credentials: admin keys and the CA key. kubeadm init creates new ones on a rebuild, and they must never be in Git.",
      "Correct. Configuration and steps rebuild the cluster; kubeadm creates fresh credentials.",
      "That is cluster data, not how to build the cluster. Backing it up is Module 12, and it doesn’t belong in Git.",
      "Mostly generated files and credentials. kubeadm writes them again from kubeadm.yaml."]),
  ],
  cards=[
    ["The three parts of a kubeconfig", "<code>clusters</code> (where, and which CA to trust), <code>users</code> (credentials), <code>contexts</code> (a cluster + a user). <code>current-context</code> picks one."],
    ["The secret in a kubeconfig", "<code>client-key-data</code>. Whoever has it is cluster admin until the certificate expires; a single certificate can’t be revoked. Mode 600, never in Git."],
    ["Use the name in <code>server</code>", "The API certificate lists <code>api.k8s.&lt;domain&gt;</code>, not VM1’s public IP, so connect by name or TLS fails."],
    ["Merging kubeconfigs", "<code>KUBECONFIG=~/.kube/config:new.conf kubectl config view --flatten</code> into one file, then <code>kubectl config rename-context</code> and <code>use-context</code>."],
    ["The control-plane taint", "<code>node-role.kubernetes.io/control-plane:NoSchedule</code> keeps app pods off k8s-1. The trailing <code>-</code> in <code>kubectl taint nodes k8s-1 …:NoSchedule-</code> removes it."],
    ["Pending with “Insufficient cpu”", "The scheduler adds up requests, not real use. Lower the requests or add capacity; nothing is broken."],
    ["Snapshots of both VMs", "Take and restore both together: a control plane and a worker from different days won’t agree."],
    ["The rebuild kit in Git", "kubeadm.yaml, the Cilium install command and the prep steps. Never admin.conf, <code>/etc/kubernetes/pki</code> or a join token."],
  ],
)
