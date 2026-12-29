# One of the two best Rails entries (a tie) of the $12 Server Challenge, by tbsvttr (MIT): Rails without Active Record or views.
#   docker build -f bench/others/rails-metal.Dockerfile -t bench-rails-metal $CHALLENGE/submissions/ruby-rails-tbsvttr
FROM ruby:4.0.10-slim
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends build-essential libyaml-dev pkg-config > /dev/null
WORKDIR /app
COPY . .
# Above 16,000 connections it would close each one after its answer. Our own app has no such limit in the benchmark.
RUN sed -i 's/ConnectionPressure.new(16_000)/ConnectionPressure.new(300_000)/' app.rb && grep -q '300_000' app.rb
# Its author pinned Ruby 4.0.5. We use the same Ruby as in apps/rails.
RUN sed -i '/^ruby /d' Gemfile && bundle install --jobs 4
ENV RAILS_ENV=production RUBY_YJIT_ENABLE=1
CMD ["bundle", "exec", "puma", "-C", "puma.rb"]
