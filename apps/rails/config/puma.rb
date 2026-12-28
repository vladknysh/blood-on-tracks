# One process: there is one CPU.
threads_count = ENV.fetch("RAILS_MAX_THREADS", 3)
threads threads_count, threads_count

bind "tcp://#{ENV.fetch("HOST", "0.0.0.0")}:#{ENV.fetch("PORT", 3000)}"

# Longer than the 65 s a proxy or load generator may keep an idle connection.
persistent_timeout 75
max_keep_alive Float::INFINITY
