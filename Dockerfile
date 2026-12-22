# Tahap 1: build binary Go. Frontend di web/ ikut ter-embed ke dalam binary.
FROM golang:1.26-alpine AS build
WORKDIR /src
COPY go.mod ./
COPY . .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /out/gachamakan .

# Tahap 2: image kecil tanpa shell. distroless/static sudah berisi sertifikat CA,
# yang dibutuhkan untuk memanggil server Overpass lewat HTTPS. Berjalan sebagai non-root.
FROM gcr.io/distroless/static-debian12:nonroot
COPY --from=build /out/gachamakan /gachamakan
EXPOSE 8080
USER nonroot:nonroot
ENTRYPOINT ["/gachamakan"]
