# Build from this folder: docker build -t bench-vein apps/vein
# Debian 13, as Vein's own Dockerfile: Blood needs Clang 16 or newer.
FROM debian:trixie-slim AS build
ARG BLOOD=0.0.26
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends clang lld curl ca-certificates git libc6-dev > /dev/null
# The official release, checked against its SHA256SUMS.txt. It has builds for arm64 and x86-64.
RUN set -eu; case "$(uname -m)" in aarch64) host=linux-arm64;; *) host=linux-x86_64;; esac; \
    url=https://github.com/anomalyco/blood/releases/download/v$BLOOD; tar=blood-$BLOOD-$host.tar.gz; \
    cd /tmp; curl -fsSLO $url/$tar; curl -fsSLO $url/SHA256SUMS.txt; \
    grep " $tar\$" SHA256SUMS.txt | sha256sum -c -; mkdir /opt/blood; tar -xzf $tar -C /opt/blood; rm $tar
ENV BLOOD_TOOLCHAIN=local
WORKDIR /src
# Vein comes from its Git tag. package.lock pins the content of every package.
COPY package.blood package.lock main.blood ./
COPY app app
COPY gen gen
RUN /opt/blood/blood pkg fetch && /opt/blood/blood build feed.main --opt 3 --lto full -o /feed

FROM debian:trixie-slim
RUN useradd --system --uid 1000 app
WORKDIR /app
COPY --from=build /feed ./feed
COPY public public
USER app
ENV HOST=0.0.0.0 PORT=3000
STOPSIGNAL SIGTERM
CMD ["./feed"]
