class Api::PostsController < Api::BaseController
  allow_unauthenticated_access only: %i[index show]
  before_action :require_valid_post_id, only: :show

  def index
    render json: { posts: Post.with_details.newest }
  end

  def show
    render json: { post: Post.with_details.find(params[:id]) }
  end

  def create
    body = params[:body]
    post = Post.new(user_id: current_user_id, username: current_username, body: (body if body.is_a?(String)))

    if post.save
      render json: { post: }, status: :created
    elsif post.errors.of_kind?(:body, :blank)
      render_error("body is required", :bad_request)
    elsif post.errors.of_kind?(:body, :too_long)
      render_error("body must be at most 500 characters", :bad_request)
    else
      raise ActiveRecord::RecordInvalid, post
    end
  end
end
