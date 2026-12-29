# Build from the repo root: docker build -f examples/feed/Dockerfile -t tracks-feed .
FROM ubuntu:24.04 AS build
ARG BLOOD=0.0.26
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends clang lld curl ca-certificates git libc6-dev > /dev/null
# The official release, checked against its SHA256SUMS.txt. It has builds for arm64 and x86-64.
RUN set -eu; case "$(uname -m)" in aarch64) host=linux-arm64;; *) host=linux-x86_64;; esac; \
    url=https://github.com/anomalyco/blood/releases/download/v$BLOOD; tar=blood-$BLOOD-$host.tar.gz; \
    cd /tmp; curl -fsSLO $url/$tar; curl -fsSLO $url/SHA256SUMS.txt; \
    grep " $tar\$" SHA256SUMS.txt | sha256sum -c -; mkdir /opt/blood; tar -xzf $tar -C /opt/blood; rm $tar
WORKDIR /src
COPY workspace.blood package.lock ./
COPY tracks tracks
COPY cli cli
COPY examples examples
RUN --mount=type=cache,target=/root/.cache/blood BLOOD_TOOLCHAIN=local /opt/blood/blood build feed.main --opt 3 --lto full -o /feed

FROM ubuntu:24.04
RUN useradd --system app
COPY --from=build /feed /usr/local/bin/feed
USER app
ENV HOST=0.0.0.0 PORT=3000
CMD ["feed"]
