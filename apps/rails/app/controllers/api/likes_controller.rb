class Api::LikesController < Api::BaseController
  before_action :require_valid_post_id

  def create
    post = Post.select(:id).find(params[:post_id])
    created = post.like_by(current_user_id)

    render json: { liked: true, already_liked: !created, post_id: post.id }, status: created ? :created : :ok
  end
end
