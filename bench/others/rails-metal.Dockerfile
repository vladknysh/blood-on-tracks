# The fastest Rails entry of the $12 Server Challenge, by tbsvttr (MIT): Rails without Active Record or views.
#   docker build -f bench/others/rails-metal.Dockerfile -t bench-rails-metal $CHALLENGE/submissions/ruby-rails-tbsvttr
FROM ruby:4.0.10-slim
RUN apt-get update -qq && apt-get install -y -qq --no-install-recommends build-essential libyaml-dev pkg-config > /dev/null
WORKDIR /app
COPY . .
RUN sed -i '/^ruby /d' Gemfile && bundle install --jobs 4
ENV RAILS_ENV=production RUBY_YJIT_ENABLE=1
CMD ["bundle", "exec", "puma", "-C", "puma.rb"]
