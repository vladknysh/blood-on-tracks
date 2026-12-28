Rails.application.routes.draw do
  root to: redirect("/web/posts", status: 302)

  namespace :web do
    # No constraints here: a route with a segment regex loses Rails' fast path helper, and the
    # pages call web_post_path and web_user_path 40 times in a list.
    resources :posts, only: %i[index show new create], format: false
    resources :users, only: :show, param: :username, format: false

    match "*path", to: "errors#not_found", via: :all, format: false
  end

  scope module: :api do
    get "health", to: "health#show", format: false
    get "feed", to: "posts#index", format: false

    # Any id gets in: a bad one is a 400 after authentication, not an unknown path.
    resources :posts, only: %i[show create], format: false, constraints: { id: %r{[^/]+}, post_id: %r{[^/]+} } do
      resource :like, only: :create
    end

    match "*path", to: "errors#not_found", via: :all, format: false
  end
end
