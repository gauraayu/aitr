# The image student code runs in. No network (--network none), read-only root, non-root user, CPU/memory/PID limits
# are applied at run time by the compiler service.
FROM ubuntu:24.04
ENV DEBIAN_FRONTEND=noninteractive LANG=C.UTF-8
RUN apt-get update && apt-get install -y --no-install-recommends \
      python3 gcc g++ openjdk-21-jdk-headless nodejs coreutils ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && ln -sf /usr/bin/python3 /usr/local/bin/python3
WORKDIR /tmp
USER 65534:65534
