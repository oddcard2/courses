/* Lesson 0.1: A container is a process. Converted in T-007 from the first engine's lessons/m0-l1.html (removed in T-008).
   Widgets are started by K8s.start() (assets/k8s-widgets.js). Quiz stems, options and "explain" texts are the
   old quiz's, unchanged; each option's own explanation was added for the shared quiz. */
(function () {
"use strict";

const CARDS = [
  ["What a container is", "An ordinary Linux process started by the host’s kernel, with a narrowed view (namespaces) and capped resources (cgroups). No virtual machine inside."],
  ["Namespaces", "Decide what a process can <b>see</b>: process IDs (PID), interfaces and ports (network), the filesystem tree (mount), the hostname (UTS)."],
  ["cgroups", "Decide how much a process can <b>use</b>: memory, CPU time, number of processes. <code>docker run --memory</code> / <code>--cpus</code> and Kubernetes <code>resources.limits</code> write them."],
  ["Shared by every container on a host", "The kernel. That is why a container can’t run a different kernel than its host."],
  ["Memory above the limit", "Not compressible: the kernel’s OOM killer ends the process. Exit code 137 = 128 + signal 9 (SIGKILL). Kubernetes shows <code>OOMKilled</code>."],
  ["CPU above the limit", "Compressible: the process is throttled (fewer time slices) and gets slower, but is never killed for it."],
  ["Containers in one pod", "Share the network namespace: they reach each other on <code>localhost</code> and can’t both use the same port."],
  ["Seeing a container from the host", "Its processes are in the host’s list under their real, larger PIDs: <code>docker run --rm --pid=host alpine ps</code> shows nginx with its host PID."]
];

const QS = [
  { id: "ps-host", type: "single", diff: 1,
    stem: "<p>You run docker run -d nginx on a Linux server. What does ps -ef on that server show?</p>",
    options: [
      ["Nothing: the container is hidden from the host", "Namespaces narrow what the container sees, not what the host sees. The host’s process list includes every container’s processes."],
      ["One process for a small virtual machine", "There is no virtual machine inside a container. The host’s kernel runs nginx directly as an ordinary process."],
      ["The nginx processes, under their host PIDs", "Correct. Inside the container nginx has small PIDs; on the host it appears under its real ones."],
      ["Only dockerd", "dockerd is in the list too, but it doesn’t run your app itself: nginx is a process of its own (Lesson 0.3 shows who starts it)."]
    ],
    correct: [2],
    explain: "<p>A container is an ordinary process. The host sees it in its full process list; only the container gets the narrowed view.</p>" },
  { id: "mem-limit", type: "single", diff: 1,
    stem: "<p>A container’s memory use goes above its memory limit. What happens?</p>",
    options: [
      ["It runs more slowly", "That is what happens with CPU, which is compressible. Memory a process already holds can’t be handed out more slowly."],
      ["It gets swapped to disk", "Docker may let a container use some swap if the host has it (see <code>--memory-swap</code>), but that only moves the ceiling: past it the process is still OOM-killed. Your Kubernetes nodes run with swap off (Lesson 2.1)."],
      ["The kernel OOM-kills it, exit code 137", "Correct. The kernel can’t take memory back from a running process, so it kills it with SIGKILL: 128 + 9 = 137."],
      ["Docker raises the limit", "Nothing raises a limit by itself. Docker and Kubernetes only write the setting; the kernel enforces it."]
    ],
    correct: [2],
    explain: "<p>Memory can’t be taken back, so the kernel’s OOM killer ends the process. 137 means it was killed by signal 9.</p>" },
  { id: "cpu-limit", type: "single", diff: 1,
    stem: "<p>Its CPU use goes above its CPU limit. What happens?</p>",
    options: [
      ["It is killed", "That is the memory behaviour. CPU time can simply be handed out more slowly, so nothing has to die."],
      ["It is throttled and gets slower", "Correct. The kernel gives it fewer time slices; it runs slower but keeps running."],
      ["It moves to another core", "The limit is on total CPU time, not on which core runs the process. Another core would not give it more time."],
      ["Docker restarts it", "Nothing crashed, so there is nothing to restart. A throttled container is slow, not restarted."]
    ],
    correct: [1],
    explain: "<p>CPU is compressible. The kernel gives the process fewer time slices; nothing crashes.</p>" },
  { id: "shared", type: "single", diff: 1,
    stem: "<p>Two containers run on the same host. What do they always share?</p>",
    options: [
      ["The network namespace", "By default each container gets its own network namespace. Containers in one pod share one on purpose, but that is a choice, not a rule."],
      ["The hostname", "The hostname lives in the UTS namespace, and each container gets its own: by default, its short container ID."],
      ["The kernel", "Correct. Namespaces are per container; there is one kernel for the whole host."],
      ["PID 1", "Each container has its own PID namespace with its own PID 1. On the host, PID 1 is systemd."]
    ],
    correct: [2],
    explain: "<p>Each container can get its own namespaces, but there is only one kernel. This is also why a container can’t run a different operating system kernel than its host.</p>" }
];

Course.lesson({
  id: "m00-l01",
  setup() { K8s.start(); },
  cards: CARDS,
  questions: QS
});
})();
