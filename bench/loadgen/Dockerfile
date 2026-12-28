FROM golang:1.26-alpine AS build
WORKDIR /src
COPY . .
RUN CGO_ENABLED=0 go build -o /loadgen .
FROM scratch
COPY --from=build /loadgen /loadgen
ENTRYPOINT ["/loadgen"]
